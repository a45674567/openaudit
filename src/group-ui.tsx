import { ComponentSetup, reviewedTrial, type Scope } from "./component-ui";
import { Consolidation } from "./organisation-ui";
import { useState, useRef } from "react";
import { Building2, FileCheck2, Layers, Plus, Download } from "lucide-react";
import { readiness, levels } from "./audit";
import { current, decimal, money, event, type Event } from "./core";
import { identity } from "./quality";
import { Sign, type Props } from "./engagement";
import { toCents, parseTrial } from "./balance";
import { download, sheet } from "./files";
import { hash } from "./bytes";
import {
  groupNotes,
  linkedReturn,
  recheckCodes,
  componentNotes,
  groupSchema,
  groupTarget,
  groupRefs,
  validateGroup,
  consolidate,
  parseAdjustments,
  type Group,
  type Component,
} from "./group";

type Desk = Props & {
  scope?: Scope;
  checkedGroup?: string;
  checkedAt?: number;
  canPrepare: boolean;
  canReview: boolean;
  open: (v: "Analytics" | "Planning" | "Workpapers") => void;
};
const empty: Component = {
  code: "",
  name: "",
  team: "Group team",
  auditor: "",
  performance: null,
  reporting: null,
  due: null,
  sent: null,
  acknowledged: null,
  received: null,
  instructions: "",
  competence: "",
  findings: "",
  review: "",
  data: null,
  paper: null,
};
const blank: Group = {
  kind: "group",
  ready: false,
  scope: "",
  risks: "",
  testing: "",
  communication: "",
  conclusion: "",
  resolution: "",
  components: [],
  adjustments: null,
  threshold: null,
  balance: null,
  trivial: null,
};
const cash = (v: string | null) => (v === null ? "" : decimal(BigInt(v)));
const cents = (v: string | null) => (v ? toCents(v) : null);
function convert(p: Group, fn: typeof cents): Group {
  return {
    ...p,
    trivial: fn(p.trivial),
    components: p.components.map((c) => ({
      ...c,
      performance: fn(c.performance),
      reporting: fn(c.reporting),
    })),
  };
}
function sourceLabel(e?: Event) {
  const p = e?.payload;
  const name =
    p?.kind === "threshold"
      ? p.basis
      : p?.kind === "paper"
        ? p.title
        : p?.kind === "balance"
          ? p.source
          : "Missing source";
  return name + " · " + e?.id.slice(0, 8);
}
function notes<T extends string>(
  labels: Record<T, string>,
  data: Record<NoInfer<T>, string>,
  edit?: (key: T, value: string) => void,
) {
  return (Object.keys(labels) as T[]).map((key) =>
    edit ? (
      <label key={key}>
        {labels[key]}
        <textarea
          name={key}
          value={data[key]}
          onChange={(e) => edit(key, e.target.value)}
        />
      </label>
    ) : (
      <p key={key}>
        <small>{labels[key]}</small>
        {data[key] || "Pending"}
      </p>
    ),
  );
}
function Totals({ p, baseline }: { p: Group; baseline: Event | undefined }) {
  const [limit, show] = useState(50);
  if (baseline?.payload.kind !== "balance")
    return <p>Select the consolidated trial balance to compare accounts.</p>;
  const result = consolidate(p, baseline.payload.trial);
  const rows = result.rows.sort(
    (a, b) => Number(a.status === "Agreed") - Number(b.status === "Agreed"),
  );
  return (
    <>
      <p>
        <strong>{result.exceptions} exceptions</strong> across {rows.length}{" "}
        accounts · components plus adjustments less group, in AUD
      </p>
      <div
        className="groupFigures"
        tabIndex={0}
        role="region"
        aria-label="Account reconciliation"
      >
        <table>
          <thead>
            <tr>
              {[
                "Account",
                "Period",
                "Components",
                "Adjustments",
                "Group",
                "Difference",
                "Result",
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).flatMap((r) =>
              (["opening", "closing"] as const).map((k) => (
                <tr key={r.account + k}>
                  <th>{r.account}</th>
                  <td>{k}</td>
                  <td>{decimal(r.components[k])}</td>
                  <td>{decimal(r.adjustments[k])}</td>
                  <td>{decimal(r.expected[k])}</td>
                  <td>{decimal(r[k])}</td>
                  <td>{r.status}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <button onClick={() => show(limit + 100)}>Show more accounts</button>
      )}
    </>
  );
}
function Details({ p, events, id }: { p: Group; events: Event[]; id: string }) {
  const [error, fail] = useState("");
  const lookup = (key: string | null) => events.find((e) => e.id === key);
  const root = events.find((e) => e.payload.kind === "eng")?.payload;
  const threshold = lookup(p.threshold)?.payload;
  async function instructions(c: Component) {
    const text = [
      "OpenAudit · Component instructions for review",
      root?.kind === "eng" ? root.name + " · " + root.period : "",
      "Group revision " + id,
      c.code + " · " + c.name,
      "For " + c.auditor,
      "Due " + (c.due ?? "Pending"),
      "Performance materiality AUD " + (cash(c.performance) || "Pending"),
      "Report misstatements above AUD " + (cash(c.reporting) || "Pending"),
      c.instructions,
      "Confirm cooperation, ethics, independence, competence and available time. Communicate changes promptly. Report findings, control deficiencies, misstatements, fraud, related parties, going concern and subsequent events.",
    ].join("\n\n");
    try {
      await download(
        "Instructions-" + c.code + ".txt",
        new TextEncoder().encode(text),
      );
    } catch (e) {
      fail(String(e));
    }
  }
  return (
    <>
      <section className="group">
        <h3>Group strategy</h3>
        <p>
          Materiality ·{" "}
          {p.threshold ? sourceLabel(lookup(p.threshold)) : "Pending"}
          {threshold?.kind === "threshold" && (
            <>
              {" "}
              · Performance{" "}
              {money(
                levels(
                  threshold.benchmark,
                  threshold.rate,
                  threshold.performance,
                ).performance,
              )}
            </>
          )}
          <br />
          Clearly trivial · AUD {cash(p.trivial) || "Pending"}
        </p>
        {notes({ scope: groupNotes.scope, risks: groupNotes.risks }, p)}
        {p.resolution && <p>Reconciliation of revisions · {p.resolution}</p>}
      </section>
      {p.components.map((c) => (
        <details className="group" key={c.code}>
          <summary>
            <strong>
              {c.code} · {c.name}
            </strong>{" "}
            · {c.auditor || c.team} ·{" "}
            {c.received
              ? "Returned " + c.received
              : "Due " + (c.due ?? "pending")}
          </summary>
          <p>
            {c.team} · {c.auditor || "Unassigned"} · Due {c.due ?? "pending"} ·
            Performance materiality AUD {cash(c.performance) || "Pending"} ·
            Reporting threshold AUD {cash(c.reporting) || "Pending"}
          </p>
          {c.team === "Component auditor" && (
            <>
              <p>
                Sent {c.sent ?? "pending"} · Acknowledged{" "}
                {c.acknowledged ?? "pending"}
              </p>
              {c.instructions && (
                <button onClick={() => instructions(c)}>
                  <Download />
                  Download instructions
                </button>
              )}
            </>
          )}
          {notes(componentNotes, c)}
          <p>
            Workpaper · {c.paper ? sourceLabel(lookup(c.paper)) : "Pending"}
          </p>
          {c.data && (
            <details>
              <summary>
                {c.data.source} · {c.data.trial.length} accounts
              </summary>
              <p>SHA-256 · {c.data.hash}</p>
              <pre>
                {c.data.trial
                  .map((r) =>
                    [r.account, cash(r.opening), cash(r.closing)].join("  "),
                  )
                  .join("\n")}
              </pre>
            </details>
          )}
        </details>
      ))}
      {error && <p role="alert">{error}</p>}
      <section className="group">
        <h3>
          Consolidation ·{" "}
          {p.balance ? sourceLabel(lookup(p.balance)) : "Pending"}
        </h3>
        {p.adjustments ? (
          <details>
            <summary>
              {p.adjustments.source} · {p.adjustments.lines.length} adjustment
              lines
            </summary>
            <p>SHA-256 · {p.adjustments.hash}</p>
            <pre>
              {p.adjustments.lines
                .map((r) =>
                  [
                    r.journal,
                    r.component,
                    r.account,
                    cash(r.opening),
                    cash(r.closing),
                    r.reason,
                  ].join("  "),
                )
                .join("\n")}
            </pre>
          </details>
        ) : (
          <p>No adjustments recorded.</p>
        )}
        <Totals p={p} baseline={lookup(p.balance)} />
        {notes(
          {
            testing: groupNotes.testing,
            communication: groupNotes.communication,
            conclusion: groupNotes.conclusion,
          },
          p,
        )}
      </section>
    </>
  );
}

function Editor({
  desk,
  base,
  parents,
  stop,
}: {
  desk: Desk;
  base: Group;
  parents: string[];
  stop: () => void;
}) {
  const { events, actor, append } = desk;
  const [p, set] = useState(() => convert({ ...base, resolution: "" }, cash)),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const message = useRef<HTMLParagraphElement>(null);
  const byId = new Map(events.map((e) => [e.id, e]));
  const { groupAudit, thresholds, balances, papers, invalid } =
    readiness(events);
  const { approved } = current(events);
  const t = byId.get(p.threshold ?? "")?.payload;
  const change = (data: Partial<Group>) => {
    fail("");
    set((v) => ({ ...v, ...data }));
  };
  function update(i: number, data: Partial<Component>) {
    change({
      components: p.components.map((v, j) => (j === i ? { ...v, ...data } : v)),
    });
  }
  function source(
    id: string | null,
    options: Event[],
    setId: (id: string | null) => void,
  ) {
    return (
      <select value={id ?? ""} onChange={(e) => setId(e.target.value || null)}>
        <option value="">Select revision</option>
        {id && !options.some((e) => e.id === id) && (
          <option value={id}>Reassess · {sourceLabel(byId.get(id))}</option>
        )}
        {options.map((v) => (
          <option key={v.id} value={v.id}>
            {sourceLabel(v)} · {approved.has(v.id) ? "Reviewed" : "Pending"}
          </option>
        ))}
      </select>
    );
  }
  function report(e: unknown) {
    fail(e instanceof Error ? e.message : String(e));
    requestAnimationFrame(() => message.current?.focus());
  }
  async function upload(file: File, i?: number) {
    wait(true);
    fail("");
    try {
      const rows = await sheet(file),
        meta = {
          source: file.name,
          hash: await hash(new Uint8Array(await file.arrayBuffer())),
        };
      if (i === undefined)
        change({ adjustments: { ...meta, lines: parseAdjustments(rows) } });
      else update(i, { data: { ...meta, trial: parseTrial(rows) } });
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  async function save(ready: boolean) {
    wait(true);
    fail("");
    try {
      const parsed = groupSchema.safeParse({ ...convert(p, cents), ready });
      if (!parsed.success) throw Error(parsed.error.issues[0].message);
      const data = parsed.data,
        target = groupTarget(events[0].eng);
      validateGroup(event(events[0].eng, data, target, parents, actor), byId);
      if (ready) {
        const usable = new Set(
          [
            ...thresholds,
            ...[...balances, ...papers]
              .filter((g) => g.length === 1 && !invalid.has(g[0].target))
              .flat(),
          ]
            .filter((e) => approved.has(e.id))
            .map((e) => e.id),
        );
        if (
          thresholds.length !== 1 ||
          groupRefs(data).some((id) => !usable.has(id))
        )
          throw Error(
            "Select current, independently reviewed materiality, balance and workpapers.",
          );
      }
      await append(data, target, parents, stop);
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  const changed =
    groupAudit.versions.some((e) => !parents.includes(e.id)) ||
    parents.length !== groupAudit.versions.length;
  return (
    <>
      <fieldset disabled={busy || !desk.canPrepare}>
        <section className="group">
          <h3>Group strategy · ASA 600</h3>
          <div className="riskGrid">
            <label>
              Group materiality
              {source(p.threshold, thresholds, (threshold) =>
                change({ threshold }),
              )}
            </label>
            <label>
              Clearly trivial · AUD
              <input
                name="trivial"
                value={p.trivial ?? ""}
                onChange={(e) => change({ trivial: e.target.value })}
              />
            </label>
          </div>
          <p>
            Group performance materiality ·{" "}
            {t?.kind === "threshold"
              ? money(levels(t.benchmark, t.rate, t.performance).performance)
              : "Pending"}
          </p>
          <label>
            Consolidated trial balance
            {source(
              p.balance,
              balances.filter((g) => g.length === 1).flat(),
              (balance) => change({ balance }),
            )}
          </label>
          {notes(
            { scope: groupNotes.scope, risks: groupNotes.risks },
            p,
            (key, value) => change({ [key]: value }),
          )}
        </section>
        <h3>Component work</h3>
        <p>
          Use one chart of accounts, reporting period and currency (AUD). Import
          CSV or XLSX with account, opening and closing columns. Use signed
          amounts and explicit zeros.
        </p>
        {p.components.map((c, i) => (
          <section className="group component" key={i}>
            <div className="heading">
              <h3>
                Component {i + 1} · {c.name || "New entity"}
              </h3>
              <button
                onClick={() =>
                  change({ components: p.components.filter((_, j) => i !== j) })
                }
              >
                Remove component
              </button>
            </div>
            <div className="riskGrid">
              {(["code", "name", "auditor"] as const).map((k, j) => (
                <label key={k}>
                  {
                    ["Code", "Entity or business unit", "Responsible auditor"][
                      j
                    ]
                  }
                  <input
                    name={k}
                    value={c[k]}
                    onChange={(e) =>
                      update(i, {
                        ...(k === "code" &&
                        c.data?.source.startsWith("Reviewed component · ")
                          ? {
                              data: null,
                              review: "",
                              paper: null,
                              received: null,
                            }
                          : {}),
                        [k]:
                          k === "code"
                            ? e.target.value.toUpperCase()
                            : e.target.value,
                      })
                    }
                  />
                </label>
              ))}
              <label>
                Work performed by
                <select
                  name="team"
                  value={c.team}
                  onChange={(e) =>
                    update(i, {
                      team: e.target.value as Component["team"],
                      sent: null,
                      acknowledged: null,
                    })
                  }
                >
                  <option>Group team</option>
                  <option>Component auditor</option>
                </select>
              </label>
              {(["performance", "reporting"] as const).map((k) => (
                <label key={k}>
                  {k === "performance"
                    ? "Performance materiality"
                    : "Reporting threshold"}{" "}
                  · AUD
                  <input
                    name={k}
                    value={c[k] ?? ""}
                    onChange={(e) => update(i, { [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <p>
              Set performance materiality below the group amount. The reporting
              threshold cannot exceed the group clearly trivial amount.
            </p>
            <div className="riskGrid">
              {(["sent", "acknowledged", "due", "received"] as const).map(
                (k, j) =>
                  j < 2 && c.team === "Group team" ? null : (
                    <label key={k}>
                      {
                        [
                          "Instructions sent",
                          "Acknowledged",
                          "Due date",
                          "Work returned",
                        ][j]
                      }
                      <input
                        name={k}
                        type="date"
                        value={c[k] ?? ""}
                        onChange={(e) =>
                          update(i, { [k]: e.target.value || null })
                        }
                      />
                    </label>
                  ),
              )}
            </div>
            {notes(componentNotes, c, (key, value) =>
              update(i, { [key]: value }),
            )}
            <label>
              Supporting workpaper
              {source(
                c.paper,
                papers
                  .filter(
                    (g) =>
                      g.length === 1 &&
                      !invalid.has(g[0].target) &&
                      g[0].payload.kind === "paper" &&
                      g[0].payload.ready,
                  )
                  .flat(),
                (paper) => update(i, { paper }),
              )}
            </label>
            <label>
              Component trial balance
              <input
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) upload(f, i);
                }}
              />
            </label>
            {desk.scope?.links
              .filter((l) => l.code === c.code)
              .map((l) => (
                <div key={l.workspace}>
                  <p>
                    {l.name} · {l.period} · Import replaces the trial in this
                    draft. Sync to check for a later revision. Import clears
                    prior findings, receipt date, workpaper link and review.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      wait(true);
                      fail("");
                      try {
                        const data = await reviewedTrial(desk.scope!, c.code);
                        update(i, {
                          data,
                          findings: "",
                          review: "",
                          paper: null,
                          received: null,
                        });
                      } catch (e) {
                        report(e);
                      } finally {
                        wait(false);
                      }
                    }}
                  >
                    Import reviewed trial · {c.code}
                  </button>
                </div>
              ))}
            {c.data && (
              <p style={{ overflowWrap: "anywhere" }}>
                {c.data.source} · {c.data.trial.length} accounts
              </p>
            )}
          </section>
        ))}
        <button
          disabled={p.components.length >= 100}
          onClick={() =>
            change({ components: [...p.components, { ...empty }] })
          }
        >
          <Plus />
          Add component
        </button>
        <section className="group">
          <h3>Consolidation testing</h3>
          <p>
            For adjustments and eliminations, use journal, component, account,
            opening, closing, reason in that order. Each journal must balance in
            both periods.
          </p>
          <label>
            Adjustment journal (optional)
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) upload(f);
              }}
            />
          </label>
          {p.adjustments && (
            <p>
              {p.adjustments.source} · {p.adjustments.lines.length} lines{" "}
              <button onClick={() => change({ adjustments: null })}>
                Remove journal
              </button>
            </p>
          )}
          <Totals p={p} baseline={byId.get(p.balance ?? "")} />
          {notes(
            {
              testing: groupNotes.testing,
              communication: groupNotes.communication,
              conclusion: groupNotes.conclusion,
            },
            p,
            (key, value) => change({ [key]: value }),
          )}
          {parents.length > 1 && (
            <label>
              How did you reconcile the competing revisions?
              <textarea
                name="resolution"
                value={p.resolution}
                onChange={(e) => change({ resolution: e.target.value })}
              />
            </label>
          )}
        </section>
        {changed && (
          <p>
            New work arrived while editing. Save a separate draft and reconcile
            both versions.
          </p>
        )}
        {error && (
          <p ref={message} tabIndex={-1} role="alert">
            {error}
          </p>
        )}
        <div className="qActions">
          <button
            className="primary"
            disabled={changed}
            onClick={() => save(true)}
          >
            Submit for review
          </button>
          <button onClick={() => save(false)}>Save group draft</button>
          <button onClick={stop}>Cancel</button>
        </div>
      </fieldset>
    </>
  );
}

export function GroupDesk(desk: Desk & { canImport: boolean }) {
  const { events, actor, canPrepare, open } = desk;
  const { groupAudit, reviewedThreshold, balances } = readiness(events);
  const { versions, status } = groupAudit;
  const [draft, edit] = useState<{
    base: Group;
    parents: string[];
    preparation?: string;
  }>();
  const top = useRef<HTMLDivElement>(null);
  function start(base: Group, preparation?: string) {
    edit({ base, parents: versions.map((e) => e.id), preparation });
    top.current?.scrollIntoView();
  }
  const p =
    versions.length === 1 && versions[0]?.payload.kind === "group"
      ? versions[0].payload
      : undefined;
  const linked = p?.components.filter((c) => linkedReturn(c));
  const checkLog = events.filter(
    (e) => e.payload.kind === "group" && recheckCodes(e).length,
  );
  const affected = versions.flatMap(recheckCodes);
  const history = events.filter(
    (e) => e.payload.kind === "group" && !versions.includes(e),
  );
  return (
    <div className="quality groupDesk" ref={top}>
      {!draft && desk.scope && desk.canPrepare && (
        <ComponentSetup scope={desk.scope} />
      )}
      {!draft && (
        <Consolidation
          events={events}
          append={desk.append}
          disabled={!desk.canImport}
          start={
            !versions.length && canPrepare
              ? (files, record) => {
                  start(
                    {
                      ...blank,
                      threshold: reviewedThreshold?.id ?? null,
                      components: files.components.map((v) => ({
                        ...empty,
                        code: v.code,
                        name: v.name,
                        data: v.data,
                      })),
                      adjustments: files.adjustments,
                    },
                    "Prepared components copied to an unsaved draft. Select the independent group balance and document your testing. Preparation source · " +
                      record.source +
                      " · " +
                      record.period +
                      " · SHA-256 " +
                      record.digest +
                      ". Rate assumptions · " +
                      record.rates,
                  );
                }
              : undefined
          }
        />
      )}
      <div className="heading">
        <h2>Group audit</h2>
        <b className="riskStatus">{draft ? "Editing" : status}</b>
      </div>
      {affected.length > 0 && (
        <section className="group" role="alert">
          <h3>Component returns need review · {affected.join(", ")}</h3>
          <p>
            The firm server could not confirm these returns. The previous
            balances and review remain in history. Ask the assigned manager to
            import the current reviewed trials, repeat testing and obtain fresh
            group and report reviews.
          </p>
        </section>
      )}
      {!draft && versions.length === 1 && !!linked?.length && (
        <section className="group" aria-label="Linked component returns">
          <h3>Linked returns · {linked.map((c) => c.code).join(", ")}</h3>
          <p role="status">
            {desk.checkedGroup === versions[0].id && desk.checkedAt
              ? "Last matched on sync · " +
                new Date(desk.checkedAt).toLocaleString()
              : "No current server check on this device."}
          </p>
          <p>
            Changes are detected when the group syncs. Reconnect before relying
            on an offline or exported copy. The firm server checks again before
            recording the report date.
          </p>
        </section>
      )}
      {!draft && checkLog.length > 0 && (
        <details className="group">
          <summary>Component reassessments · {checkLog.length}</summary>
          {checkLog.map((e) => (
            <p key={e.id}>
              {new Date(e.at).toLocaleString()} · {recheckCodes(e).join(", ")} ·
              Reopened {e.parents[0].slice(0, 8)} as {e.id.slice(0, 8)}
            </p>
          ))}
        </details>
      )}
      {draft?.preparation && <p role="status">{draft.preparation}</p>}
      {draft ? (
        <Editor
          desk={desk}
          {...draft}
          stop={() => {
            edit(undefined);
            top.current?.scrollIntoView();
          }}
        />
      ) : (
        <>
          {status !== "Conflict" && (
            <div className="qSteps">
              <div>
                <Building2 />
                <small>Components</small>
                <strong>{p?.components.length ?? 0}</strong>
              </div>
              <div>
                <FileCheck2 />
                <small>Work returned</small>
                <strong>
                  {p?.components.filter((c) => c.received).length ?? 0}
                </strong>
              </div>
              <div>
                <Layers />
                <small>Adjustment lines</small>
                <strong>{p?.adjustments?.lines.length ?? 0}</strong>
              </div>
            </div>
          )}
          {!versions.length ? (
            <section className="group">
              <h3>Plan the group audit · ASA 600</h3>
              <p>
                Coordinate components, record two-way communication and test the
                consolidation against a reviewed group trial balance. Keep
                component information within the authorised engagement team.
              </p>
              <div className="qActions">
                {canPrepare && (
                  <button
                    className="primary"
                    onClick={() =>
                      start({
                        ...blank,
                        threshold: reviewedThreshold?.id ?? null,
                        balance:
                          balances.length === 1 && balances[0].length === 1
                            ? balances[0][0].id
                            : null,
                      })
                    }
                  >
                    Start group audit
                  </button>
                )}
                {(["Planning", "Analytics", "Workpapers"] as const).map((v) => (
                  <button key={v} onClick={() => open(v)}>
                    {v}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <>
              {status === "Conflict" && (
                <p>
                  Compare the versions below. Choose a starting version and
                  incorporate changes before saving the reconciliation.
                </p>
              )}
              {["Reassess", "Pending source review"].includes(status) && (
                <p>
                  Review current materiality, trial balance and component
                  workpapers. Revisit changed sources before submitting again.
                </p>
              )}
              {versions.map(
                (e) =>
                  e.payload.kind === "group" && (
                    <div key={e.id}>
                      <div className="heading">
                        <h3>
                          {e.by} · {new Date(e.at).toLocaleString()}
                        </h3>
                        {canPrepare && (
                          <button
                            onClick={() => {
                              if (e.payload.kind === "group") start(e.payload);
                            }}
                          >
                            {versions.length === 1
                              ? "Revise group audit"
                              : "Use as starting version"}
                          </button>
                        )}
                      </div>
                      <Details p={e.payload} id={e.id} events={events} />
                      {(status === "Reviewed" ||
                        (desk.canReview && status === "Awaiting review")) &&
                        (identity(e.by) !== identity(actor) ||
                        status === "Reviewed" ? (
                          <Sign {...desk} e={e} />
                        ) : (
                          <p>Another auditor must review this revision.</p>
                        ))}
                    </div>
                  ),
              )}
            </>
          )}
          {history.length > 0 && (
            <details>
              <summary>Previous revisions · {history.length}</summary>
              {history.map(
                (e) =>
                  e.payload.kind === "group" && (
                    <details key={e.id}>
                      <summary>
                        {e.by} · {e.at}
                      </summary>
                      <Details id={e.id} p={e.payload} events={events} />
                    </details>
                  ),
              )}
            </details>
          )}
        </>
      )}
    </div>
  );
}
