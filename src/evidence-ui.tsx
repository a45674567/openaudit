import { useMemo, useState } from "react";
import {
  current,
  money,
  decimal,
  amount,
  type Event,
  type Row,
  type Doc,
  type Box,
} from "./core";
import {
  details,
  layouts,
  emptyLayout,
  labels,
  type Layout,
} from "./extraction";
import {
  allocate,
  bankDraft,
  portions,
  proposeBank,
  reconcile,
  statement,
  usage,
  type Movement,
  type Proposal,
} from "./settlement";
import { sheet } from "./files";
import { hash } from "./bytes";

type Commit = (changes: Event[], expected: Event[]) => Promise<void>;
export function LayoutPicker({
  events,
  layout,
  select,
}: {
  events: Event[];
  layout: Layout;
  select: (l: Layout) => void;
}) {
  const available = useMemo(() => layouts(events), [events]);
  return (
    <details className="group">
      <summary>PDF extraction layout · {layout.name || "Automatic"}</summary>
      <p>
        Use literal labels at the start of a line. The value follows the label.
        Leave optional fields blank for automatic detection.
      </p>
      <label>
        Saved layout
        <select
          value={
            available.some((l) => l.name === layout.name) ? layout.name : ""
          }
          onChange={(e) =>
            select(
              available.find((l) => l.name === e.target.value) ?? emptyLayout,
            )
          }
        >
          <option value="">Automatic or new</option>
          {available.map((l) => (
            <option key={l.name}>{l.name}</option>
          ))}
        </select>
      </label>
      <label>
        Layout name
        <input
          maxLength={64}
          value={layout.name}
          onChange={(e) => select({ ...layout, name: e.target.value })}
        />
      </label>
      {labels.map((k, i) => (
        <label key={k}>
          {k} label
          <input
            maxLength={64}
            value={layout[k]}
            placeholder={
              ["Issued by", "Bill ref", "Issued on", "Gross payable"][i]
            }
            onChange={(e) => select({ ...layout, [k]: e.target.value })}
          />
        </label>
      ))}
      <p>
        Applies to this PDF batch. Named layouts are saved with the documents in
        this engagement. Reusing a name updates the next import.
      </p>
      <button onClick={() => select(emptyLayout)}>Reset layout</button>
    </details>
  );
}
export function Extracted({ source }: { source?: Event }) {
  const data = details(source);
  if (!data) return null;
  return (
    <details className="group">
      <summary>
        Extraction · {data.kind} · {data.lines.length} items · {data.pages}{" "}
        pages {data.warnings.length ? " · Check source" : ""}
      </summary>
      <p>
        {data.layout?.name || "Automatic"} · {data.inspected} pages inspected{" "}
        {data.totalPage && " · Total on page " + data.totalPage}
      </p>
      {data.warnings.map((w) => (
        <p key={w}>{w}</p>
      ))}
      {!!data.skipped.length && <p>Unread pages {data.skipped.join(", ")}</p>}
      {!!data.lines.length && (
        <div className="oaTable">
          <table>
            <thead>
              <tr>
                {["Page", "Item", "Qty", "Unit", "Amount"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.lines.map((l) => (
                <tr key={l.page + "-" + l.line}>
                  <td>{l.page}</td>
                  <td>{l.description}</td>
                  <td>{l.quantity}</td>
                  <td>{l.unit}</td>
                  <td>{decimal(l.cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p>
        Verify items against the PDF. Line values retain printed signs and may
        exclude tax.
      </p>
    </details>
  );
}
const rowName = (r: Row) =>
  [r.invoice, r.supplier, money(r.cents), r.source + " #" + r.line].join(" · ");
export function Allocator({
  events,
  row,
  docs,
  start,
  by,
  commit,
}: {
  events: Event[];
  row: Row;
  docs: Doc[];
  start: { doc: string; region?: Box }[];
  by: string;
  commit: Commit;
}) {
  const [base] = useState(events);
  const { rows, state } = useMemo(() => current(base), [base]);
  const ledger = useMemo(() => usage(base), [base]);
  function initial(r: Row, ids: string[]) {
    const info = state(r.id);
    const previous =
      info.decision?.status === "Matched"
        ? portions(info.versions[0], ledger.byId)
        : [];
    return ids.map((doc) => ({
      doc,
      row: r.id,
      value: decimal(
        previous.find((v) => v.doc === doc)?.cents ??
          ledger.byId.get(doc)?.cents ??
          0,
      ),
    }));
  }
  const [lines, set] = useState(() =>
      initial(
        row,
        start.map((v) => v.doc),
      ),
    ),
    [reason, note] = useState(""),
    [error, fail] = useState(""),
    [pending, busy] = useState(false);
  const groups = [...new Set(lines.map((line) => line.row))],
    all = rows.filter(
      (r) =>
        r.currency === "AUD" &&
        state(r.id).versions.length < 2 &&
        !groups.includes(r.id),
    );
  const changes = (next: Proposal[]) => {
    set(next);
    fail("");
  };
  const used = (d: Doc) => {
    let n = ledger.used.get(d.hash) ?? 0n;
    for (const id of groups) {
      const info = state(id);
      if (info.decision?.status === "Matched")
        for (const v of portions(info.versions[0], ledger.byId))
          if (ledger.byId.get(v.doc)?.hash === d.hash) n -= BigInt(v.cents);
    }
    for (const l of lines)
      if (ledger.byId.get(l.doc)?.hash === d.hash) n += BigInt(amount(l.value));
    return n;
  };
  const display = (fn: () => bigint) => {
    try {
      return money(fn());
    } catch {
      return "Check amount";
    }
  };
  return (
    <div className="oaEditor">
      <p>
        Enter each payment in AUD. Credits are negative. Saving replaces the
        evidence links for the transactions shown and requires fresh review.
      </p>
      {groups.map((id) => {
        const r = rows.find((r) => r.id === id)!;
        const group = lines.filter((v) => v.row === id);
        return (
          <section className="group" key={id}>
            <strong>{rowName(r)}</strong>
            {group.map((l) => {
              const idx = lines.indexOf(l),
                d = ledger.byId.get(l.doc)!;
              const update = (patch: Partial<Proposal>) =>
                changes(lines.map((v) => (v === l ? { ...v, ...patch } : v)));
              return (
                <div key={idx} className="oaLine">
                  <label>
                    Invoice or credit
                    <select
                      value={l.doc}
                      onChange={(e) =>
                        update({
                          doc: e.target.value,
                          value: decimal(
                            ledger.byId.get(e.target.value)!.cents,
                          ),
                        })
                      }
                    >
                      {docs.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} · {money(x.cents)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Allocated AUD
                    <input
                      inputMode="decimal"
                      value={l.value}
                      onChange={(e) => update({ value: e.target.value })}
                    />
                  </label>
                  <button
                    disabled={lines.length === 1}
                    onClick={() => changes(lines.filter((v) => v !== l))}
                  >
                    Remove
                  </button>
                  <small>
                    Unused on {d.name} ·{" "}
                    {display(() => BigInt(d.cents) - used(d))}
                  </small>
                </div>
              );
            })}
            <div className="oaTools">
              <button
                onClick={() => {
                  const d = docs.find(
                    (d) => !group.some((l) => l.doc === d.id),
                  );
                  if (d) changes([...lines, ...initial(r, [d.id])]);
                }}
                disabled={docs.length <= group.length}
              >
                Add document
              </button>
              <b>
                Difference{" "}
                {display(
                  () =>
                    BigInt(r.cents) -
                    group.reduce((n, l) => n + BigInt(amount(l.value)), 0n),
                )}
              </b>
            </div>
          </section>
        );
      })}
      <label>
        Include another transaction
        <select
          value=""
          onChange={(e) => {
            const r = all.find((r) => r.id === e.target.value);
            if (!r) return;
            const links = state(r.id).decision?.links;
            changes([
              ...lines,
              ...initial(
                r,
                links?.length ? links.map((l) => l.doc) : [lines[0].doc],
              ),
            ]);
          }}
        >
          <option value="">Select a payment</option>
          {all.map((r) => (
            <option key={r.id} value={r.id}>
              {rowName(r)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Allocation explanation
        <input value={reason} onChange={(e) => note(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        disabled={pending || !reason.trim()}
        onClick={async () => {
          busy(true);
          try {
            await commit(
              allocate(
                base,
                lines,
                reason,
                by,
                new Map(start.map((l) => [row.id + l.doc, l.region])),
              ),
              base,
            );
          } catch (e) {
            fail(String(e));
          } finally {
            busy(false);
          }
        }}
      >
        Save allocations
      </button>
    </div>
  );
}
export function Register({
  events,
  open,
}: {
  events: Event[];
  open: (row: Row) => void;
}) {
  const { rows, state } = useMemo(() => current(events), [events]);
  const { problems, byId, used } = useMemo(() => usage(events), [events]);
  return (
    <details className="group">
      <summary>
        Allocated invoices · {used.size} sources · {problems.size} conflicts
      </summary>
      <p>
        Matched transactions share the available amount of each original PDF. A
        conventional match uses the whole amount. Open a row to revise it.
      </p>
      {rows
        .filter(
          (r) =>
            problems.has(r.id) || state(r.id).decision?.status === "Matched",
        )
        .map((r) => {
          const info = state(r.id);
          let amounts = "Resolve conflict";
          try {
            if (info.decision?.status === "Matched")
              amounts = portions(info.versions[0], byId)
                .map((x) => {
                  const d = byId.get(x.doc)!;
                  return (
                    d.name +
                    " " +
                    money(x.cents) +
                    " · remaining " +
                    money(BigInt(d.cents) - (used.get(d.hash) ?? 0n))
                  );
                })
                .join(" / ");
          } catch {
            amounts = "Check allocation";
          }
          return (
            <button className="doc" key={r.id} onClick={() => open(r)}>
              {problems.has(r.id) && "Check · "}
              {r.invoice} · {amounts}
            </button>
          );
        })}
    </details>
  );
}
export function Bank({
  events,
  by,
  commit,
  disabled,
}: {
  events: Event[];
  by: string;
  commit: Commit;
  disabled: boolean;
}) {
  const { rows } = useMemo(() => current(events), [events]);
  const [source, load] = useState<{
      name: string;
      hash: string;
      lines: Movement[];
    }>(),
    [choices, choose] = useState<string[][]>([]),
    [sign, direction] = useState(-1),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const selected = new Set(choices.flat());
  let totals: ReturnType<typeof reconcile> | undefined,
    problem = "";
  try {
    if (source) totals = reconcile(source.lines, rows, choices, sign, from, to);
  } catch (e) {
    problem = String(e);
  }
  return (
    <details className="group">
      <summary>Bank reconciliation</summary>
      <p>
        Load a synthetic AUD CSV or XLSX with Date (YYYY-MM-DD), Reference and
        signed Amount. Deposits are positive. Check every exact date, reference
        and amount suggestion. Save a draft to retain the results.
      </p>
      <label>
        Listing sign
        <select
          value={sign}
          disabled={busy}
          onChange={(e) => {
            const n = Number(e.target.value);
            direction(n);
            if (source) choose(proposeBank(source.lines, rows, n));
            say("");
          }}
        >
          <option value={-1}>Purchases are withdrawals</option>
          <option value={1}>Same signs as bank</option>
        </select>
      </label>
      <label>
        Bank statement
        <input
          type="file"
          accept=".csv,.xlsx"
          disabled={busy || disabled}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = "";
            wait(true);
            say("");
            load(undefined);
            start("");
            end("");
            try {
              const lines = statement(await sheet(file));
              choose(proposeBank(lines, rows, sign));
              load({
                name: file.name,
                hash: await hash(new Uint8Array(await file.arrayBuffer())),
                lines,
              });
            } catch (e) {
              say(String(e));
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {source && (
        <>
          <div className="oaTools">
            <label>
              Opening AUD
              <input value={from} onChange={(e) => start(e.target.value)} />
            </label>
            <label>
              Closing AUD
              <input value={to} onChange={(e) => end(e.target.value)} />
            </label>
          </div>
          {source.lines.map((l, i) => (
            <details key={l.line} className="group">
              <summary>
                {l.date} · {l.reference} · {money(l.cents)} ·{" "}
                {choices[i].length
                  ? choices[i].length + " selected"
                  : "Outstanding"}
              </summary>
              {choices[i].map((id) => (
                <button
                  key={id}
                  onClick={() => {
                    choose(
                      choices.map((a, j) =>
                        i === j ? a.filter((v) => v !== id) : a,
                      ),
                    );
                    say("");
                  }}
                >
                  Remove {rows.find((r) => r.id === id)?.invoice}
                </button>
              ))}
              <BankChoice
                rows={rows}
                selected={selected}
                add={(id) => {
                  choose(choices.map((a, j) => (i === j ? [...a, id] : a)));
                  say("");
                }}
              />
            </details>
          ))}
          {totals ? (
            <p role="status">
              Balance difference {money(totals.difference)} · Matched{" "}
              {money(totals.matched)} · Outstanding {totals.outstanding} ·
              Unassigned listing rows {totals.unassigned}
            </p>
          ) : (
            <p>
              {from && to
                ? problem
                : "Enter both balances to check the statement."}
            </p>
          )}
          <button
            disabled={!totals || disabled || busy}
            onClick={async () => {
              wait(true);
              try {
                await commit(
                  [
                    bankDraft(
                      events,
                      source.name,
                      source.hash,
                      source.lines,
                      choices,
                      sign,
                      from,
                      to,
                      by,
                    ),
                  ],
                  events,
                );
                say("Bank draft saved in Workpapers.");
                load(undefined);
              } catch (e) {
                say(String(e));
              } finally {
                wait(false);
              }
            }}
          >
            Save bank draft
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
function BankChoice({
  rows,
  selected,
  add,
}: {
  rows: Row[];
  selected: Set<string>;
  add: (id: string) => void;
}) {
  const [expanded, show] = useState(false);
  return expanded ? (
    <label>
      Assign transaction
      <select value="" onChange={(e) => e.target.value && add(e.target.value)}>
        <option value="">Select a row</option>
        {rows
          .filter((r) => !selected.has(r.id) && r.currency === "AUD")
          .map((r) => (
            <option key={r.id} value={r.id}>
              {rowName(r)}
            </option>
          ))}
      </select>
    </label>
  ) : (
    <button onClick={() => show(true)}>Choose transaction</button>
  );
}

import { importExchange } from "./exchange";
export function ExcelReview({
  events,
  by,
  commit,
}: {
  events: Event[];
  by: string;
  commit: Commit;
}) {
  const [pending, preview] = useState<{ base: Event[]; edits: Event[] }>(),
    [error, say] = useState(""),
    [busy, wait] = useState(false);
  return (
    <details className="group">
      <summary>Excel workpaper updates</summary>
      <p>
        Choose the extracted Working paper.xlsx after editing Results and
        Conclusion on Updates. Only existing unsubmitted drafts can be revised.
        Check each change before saving.
      </p>
      <label>
        Edited workbook
        <input
          type="file"
          accept=".xlsx"
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            preview(undefined);
            say("");
            wait(true);
            try {
              preview({
                base: events,
                edits: await importExchange(f, events, by),
              });
            } catch (e) {
              say(String(e));
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {pending && (
        <div className="oaEditor">
          {pending.edits.map((e) => {
            const original = pending.base.find(
                (o) => o.id === e.parents[0],
              )?.payload,
              p = e.payload;
            if (original?.kind !== "paper" || p.kind !== "paper") return null;
            return (
              <div className="group" key={e.id}>
                <b>{p.title}</b>
                {(["result", "conclusion"] as const).map((k) =>
                  original[k] === p[k] ? null : (
                    <div key={k}>
                      <p>{k === "result" ? "Results" : "Conclusion"}</p>
                      <del>{original[k] || "(empty)"}</del>
                      <br />
                      <ins>{p[k] || "(empty)"}</ins>
                    </div>
                  ),
                )}
              </div>
            );
          })}
          <button
            disabled={busy}
            className="primary"
            onClick={async () => {
              wait(true);
              try {
                await commit(pending.edits, pending.base);
              } catch (e) {
                say(String(e));
              } finally {
                wait(false);
              }
            }}
          >
            Apply {pending.edits.length} draft changes
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
