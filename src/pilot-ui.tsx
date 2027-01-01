import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { DeviceAdmin } from "./collaboration";
import { db, isUnlocked, endGrant, type Connection } from "./store";
import {
  amount,
  current,
  decimal,
  isFrozen,
  money,
  type Doc,
  type Event,
  type Row,
} from "./core";
import type { Props } from "./engagement";
import { paper, patterns, contextLabel, sectors } from "./pilot";
import { destinations } from "./desktop";
import { Viewer } from "./viewer";
import { download } from "./files";

export function Finder({
  events,
  go,
  pick,
  document,
  openPaper,
}: {
  events: Event[];
  go: (view: string) => void;
  pick: (r: Row) => void;
  document: (id: string) => void;
  openPaper: (target: string) => void;
}) {
  const [q, search] = useState("");
  const term = q.toLowerCase().trim();
  const { rows, heads } = useMemo(() => current(events), [events]);
  const items = [...destinations].map((label) => ({
    label,
    action: () => go(label),
  }));
  if (term) {
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const e of events) {
      const p = e.payload,
        r = byId.get(e.target),
        label = contextLabel(e);
      if (!label || !label.toLowerCase().includes(term)) continue;
      if (r)
        items.push({
          label: p.kind + " · " + label.slice(0, 128),
          action: () => pick(r),
        });
      else if (
        p.kind === "paper" &&
        heads.get(e.target)?.some((v) => v.id === e.id)
      )
        items.push({
          label: "Workpaper · " + label,
          action: () => openPaper(e.target),
        });
      else if (
        p.kind === "risk" &&
        heads.get(e.target)?.some((v) => v.id === e.id)
      )
        items.push({ label: "Risk · " + label, action: () => go("Risks") });
      else if (
        p.kind === "doc" &&
        !Object.keys(p.value).some((k) => k.endsWith("Pages"))
      )
        items.push({
          label: "Document · " + label,
          action: () => document(e.target),
        });
    }
  }
  const found = items
    .filter((x) => x.label.toLowerCase().includes(term))
    .slice(0, 50);
  return (
    <>
      <input
        className="finder"
        autoFocus
        type="search"
        aria-label="Search this engagement"
        placeholder="Search records and sections"
        value={q}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") found[0]?.action();
        }}
      />
      <small>Up to 50 results · change shortcut in Settings</small>
      {found.map((x, i) => (
        <button key={i} className="doc" onClick={x.action}>
          {x.label}
        </button>
      ))}
      {!found.length && <p>No matching records or sections.</p>}
    </>
  );
}
export function Device({
  eng,
  connection,
}: {
  eng: string;
  connection: Connection | null;
}) {
  const info = useLiveQuery(async () => {
    const [outbox, grant, parts, storage] = await Promise.all([
      db.outbox.where({ eng }).toArray(),
      db.grants.get(eng),
      db.parts
        .where("id")
        .startsWith(eng + ":")
        .count(),
      navigator.storage?.estimate?.().catch(() => undefined),
    ]);
    return { outbox, grant, parts, storage };
  }, [eng]);
  if (!info) return null;
  const { outbox, grant, parts, storage } = info;
  return (
    <details className="device">
      <summary>Device and sync status</summary>
      <p>
        OpenAudit 0.66.0 ·{" "}
        {"__TAURI_INTERNALS__" in window ? "Desktop" : "Browser"} ·{" "}
        {navigator.onLine ? "Online" : "Offline"} ·{" "}
        {isUnlocked() ? "Vault unlocked" : "Vault off"}
      </p>
      {grant?.device && <p>Registered device · {grant.device}</p>}
      {grant?.renewed && (
        <p>Last verified · {new Date(grant.renewed).toLocaleString()}</p>
      )}
      {grant && (
        <button
          type="button"
          onClick={async () => {
            await endGrant(eng);
            location.reload();
          }}
        >
          Lock this engagement on this profile
        </button>
      )}
      {connection?.deviceAdmin && grant?.session === connection.session && (
        <DeviceAdmin connection={connection} eng={eng} />
      )}
      {storage?.usage !== undefined && (
        <p>Local storage used · {Math.ceil(storage.usage / 1048576)} MiB</p>
      )}
      <p>
        {grant
          ? grant.role +
            " · offline access until " +
            new Date(grant.expires).toLocaleString()
          : "Standalone copy"}
      </p>
      <p>
        {outbox.length} local records outside the server ·{" "}
        {outbox.filter((o) => o.held).length} held · {parts} cached transfer
        parts
      </p>
      <p>
        Keep this profile intact until outstanding changes have been reconciled.
        A server backup cannot restore local-only work.
      </p>
      <button
        type="button"
        onClick={() => {
          for (const k of Object.keys(sessionStorage))
            if (k.startsWith("sync")) sessionStorage.removeItem(k);
          location.reload();
        }}
      >
        Disconnect all engagements in this tab
      </button>
    </details>
  );
}
export function Overview({
  events,
  append,
  go,
}: Props & { go: (s: string) => void }) {
  const { heads, rows, state, approved } = current(events);
  const active = [...heads.values()];
  const papers = active.flatMap((h) =>
    h.length === 1 && h[0].payload.kind === "paper" ? [h[0]] : [],
  );
  const load = new Map<string, number>();
  for (const e of papers)
    if (e.payload.kind === "paper" && !approved.has(e.id)) {
      const name = e.payload.owner || "Unassigned";
      load.set(name, (load.get(name) ?? 0) + 1);
    }
  const [sector, set] = useState<keyof typeof sectors>("SME");
  return (
    <details className="group overview">
      <summary>Engagement dashboard</summary>
      <div className="meterRow">
        <button onClick={() => go("Workbench")}>
          {rows.filter((r) => state(r.id).status === "Pending").length} pending
          transactions
        </button>
        <button onClick={() => go("Workpapers")}>
          {papers.filter((e) => !approved.has(e.id)).length} unreviewed papers
        </button>
        <button onClick={() => go("Activity")}>
          {active.filter((v) => v.length > 1).length} conflicting records
        </button>
      </div>
      <h3>Work awaiting review by owner</h3>
      {[...load].map(([name, n]) => (
        <p key={name}>
          {name} · {n}
        </p>
      ))}
      {!load.size && <p>No outstanding workpapers.</p>}
      <label>
        Industry prompts
        <select
          value={sector}
          onChange={(e) => set(e.target.value as typeof sector)}
        >
          {Object.keys(sectors).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {sectors[sector].map((s, i) => (
        <button
          className="doc"
          key={s}
          disabled={isFrozen(events)}
          onClick={() =>
            append(
              paper(sector + " · " + s.split(" ").slice(0, 3).join(" "), s),
              undefined,
              [],
              () => go("Workpapers"),
            )
          }
        >
          Create draft · {s}
        </button>
      ))}
      <small>
        Tailor procedures to the current engagement and assess the risk before
        use.
      </small>
    </details>
  );
}
export function Trends({ events, pick, append }: Props) {
  const { rows } = useMemo(() => current(events), [events]);
  const groups = useMemo(() => patterns(rows), [rows]);
  const [limit, show] = useState(10);
  const [message, report] = useState("");
  const totals = new Map<string, bigint>();
  for (const row of rows)
    if (row.date)
      totals.set(
        row.date.slice(0, 7),
        (totals.get(row.date.slice(0, 7)) || 0n) + BigInt(row.cents),
      );
  const periods = [...totals].sort(([a], [b]) => a.localeCompare(b));
  const peak = periods.reduce((m, [, v]) => (v > m ? v : -v > m ? -v : m), 1n);
  return (
    <>
      <details className="group">
        <summary>Supplier checks · {groups.length} groups</summary>
        <p>
          Groups ignore punctuation and common company suffixes. Inspect
          same-day payments, repeated references and opposing amounts. Groups
          can overlap.
        </p>
        <button
          onClick={() =>
            download(
              "Supplier-checks.json",
              new TextEncoder().encode(
                JSON.stringify(
                  {
                    rules: "supplier-1",
                    population: rows.map((r) => r.id),
                    groups: groups.map(({ reason, total, items }) => ({
                      reason,
                      totalCents: String(total),
                      rows: items.map((r) => r.id),
                    })),
                  },
                  null,
                  2,
                ),
              ),
            )
          }
        >
          Export group details
        </button>
        {groups.slice(0, limit).map(({ reason, items, total }, i) => (
          <details key={i}>
            <summary>
              {reason} · {items[0].supplier} · {items.length} lines ·{" "}
              {money(total)}
            </summary>
            {items.slice(0, 50).map((r) => (
              <button className="doc" key={r.id} onClick={() => pick(r)}>
                {r.date} · {r.invoice} · {money(r.cents)}
              </button>
            ))}
            {items.length > 50 && (
              <small>First 50 rows shown. Export for the complete group.</small>
            )}
          </details>
        ))}
        {groups.length > limit && (
          <button onClick={() => show(limit + 10)}>Show more groups</button>
        )}
      </details>
      <details className="group">
        <summary>Monthly transaction movements</summary>
        <p>
          Accepted listing amounts including credits, in AUD. Compare adjacent
          populated periods.
        </p>
        {periods.map(([period, v], i) => (
          <div className="movement" key={period}>
            <b>{period}</b>
            <meter
              aria-label={period + " absolute amount"}
              min={0}
              max={10000}
              value={Number(((v < 0n ? -v : v) * 10000n) / peak)}
            />
            <span>
              {money(v)} {i > 0 && " · Δ " + money(v - periods[i - 1][1])}
            </span>
          </div>
        ))}
      </details>
      <details className="group">
        <summary>Australian reconciliation draft</summary>
        <p>
          Enter amounts for the same period and basis in AUD. Check signs and
          source documents. No tax rate or statutory obligation is inferred.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget),
              get = (k: string) => String(form.get(k)).trim();
            try {
              const book = BigInt(amount(get("book"))),
                external = BigInt(amount(get("external")));
              if (!get("basis"))
                throw Error("Identify the period and sources.");
              const draft = paper(
                get("topic") + " reconciliation",
                "Agree the ledger to the external schedule and investigate reconciling items.",
              );
              draft.result =
                get("basis") +
                "\nLedger AUD " +
                decimal(book) +
                "\nExternal AUD " +
                decimal(external) +
                "\nDifference AUD " +
                decimal(book - external);
              report("");
              void append(draft, undefined, [], () =>
                report("Draft created in Workpapers."),
              );
            } catch (err) {
              report(String(err));
            }
          }}
        >
          <label>
            Schedule
            <select name="topic">
              {[
                "GST / BAS",
                "PAYG withholding",
                "Superannuation",
                "Statement tie-out",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Period, basis and source references
            <input name="basis" maxLength={1000} required />
          </label>
          <label>
            Ledger amount
            <input name="book" required />
          </label>
          <label>
            External amount
            <input name="external" required />
          </label>
          <button disabled={isFrozen(events)}>Save reconciliation draft</button>
          <p role="status">{message}</p>
        </form>
      </details>
    </>
  );
}
export function Compare({ doc, docs }: { doc: Doc; docs: Doc[] }) {
  const [id, set] = useState("");
  const second = docs.find((d) => d.id === id);
  return (
    <>
      <select
        aria-label="Compare with another PDF"
        value={id}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">Single document</option>
        {docs
          .filter((d) => d.id !== doc.id)
          .map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
      </select>
      {second ? (
        <div className="comparePdfs">
          {[doc, second].map((d) => (
            <section key={d.id}>
              <Viewer doc={d} region={d.region} />
            </section>
          ))}
        </div>
      ) : (
        <Viewer doc={doc} region={doc.region} />
      )}
    </>
  );
}

import { actions, threads, threadKey, type Action } from "./pilot";
import { event } from "./core";
import { save } from "./store";
export function Conversations({
  events,
  row,
  actor,
  run,
}: {
  events: Event[];
  row: Row;
  actor: string;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const groups = threads(events, row.id);
  const show = (e: Event) => (
    <p>
      {e.by} · {new Date(e.at).toLocaleString()}
      <br />
      {e.payload.kind === "note" && e.payload.text}
    </p>
  );
  return (
    <>
      {groups.map(({ root, status, updates }) => (
        <details className="group" key={root.id}>
          <summary>
            {status} · {root.by} ·{" "}
            {root.payload.kind === "note" && root.payload.text.slice(0, 60)}
          </summary>
          {show(root)}
          {updates.map((u) => (
            <div key={u.event.id}>
              <strong>{u.action}</strong>
              {show(u.event)}
            </div>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                data = new FormData(form),
                text = String(data.get("reply")).trim(),
                action = String(data.get("action")) as Action;
              if (!text) return;
              run(async () => {
                const note = event(
                  root.eng,
                  { kind: "note", text },
                  row.id,
                  [],
                  actor,
                );
                note.extensions = { [threadKey]: { parent: root.id, action } };
                await save([note]);
                form.reset();
              });
            }}
          >
            <label>
              Comment action
              <select name="action">
                {actions.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label>
              Response or reason
              <textarea name="reply" maxLength={10000} required />
            </label>
            <button disabled={isFrozen(events)}>Record response</button>
          </form>
          <small>
            Thread status is advisory. Approval requires a separate revision
            review.
          </small>
        </details>
      ))}
    </>
  );
}
