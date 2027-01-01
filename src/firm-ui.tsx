import { EditionEditor, EditionPanel } from "./edition-ui";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Building2,
  ClipboardCheck,
  ShieldCheck,
  CalendarDays,
  Plus,
  Cloud,
  HardDrive,
} from "lucide-react";
import {
  areas,
  firmState,
  approvedEdition,
  canWrite,
  select,
  type Entry,
  type Kind,
} from "./firm";
import { FirmForm, Details, titles, type Edit } from "./firm-form";
import { firmBook } from "./firm-files";
import {
  loadFirm,
  record,
  locked,
  connectFirm,
  syncFirm,
  backup,
  restoreFirm,
  type Session,
} from "./firm-store";
import { download } from "./files";
import "./firm.css";

const tabs = [
  "Overview",
  "Staffing",
  "Methodology",
  "Quality risks",
  "Independence",
  "Monitoring",
  "Evaluation",
  "History",
] as const;
type Tab = (typeof tabs)[number];
const day = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export function FirmDesk({ localName }: { localName: string }) {
  const [first, windowStart] = useState(day),
    [limit, capacityLimit] = useState("38");
  const [session, setSession] = useState<Session | null>(() =>
    JSON.parse(sessionStorage.getItem("firmSession") || "null"),
  );
  const stored = useLiveQuery(
    async () => ({ ...(await loadFirm(session)), session }),
    [session],
  );
  const [tab, setTab] = useState<Tab>("Overview"),
    [edit, setEdit] = useState<Edit>(),
    [settings, configure] = useState(false),
    [error, setError] = useState(""),
    [sync, status] = useState(""),
    [now, tick] = useState(Date.now);
  useEffect(() => {
    if (!session) return;
    let active = true,
      timer = 0;
    const poll = async () => {
      try {
        await syncFirm(session);
        if (active) status("Synced");
      } catch (e) {
        if (active) status(e instanceof TypeError ? "Offline" : String(e));
      }
      if (active) timer = window.setTimeout(poll, 5000);
    };
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [session]);
  const expires = stored?.w.expires;
  useEffect(() => {
    const t = setTimeout(
      () => tick(Date.now()),
      Math.min(30000, expires && expires > now ? expires - now + 1 : 30000),
    );
    return () => clearTimeout(t);
  }, [now, expires]);
  function change(s: Session | null) {
    sessionStorage.setItem("firmSession", JSON.stringify(s));
    setSession(s);
    configure(false);
    setError("");
    status("");
    setTab("Overview");
    setEdit(undefined);
  }
  async function attempt(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    }
  }
  if (!stored || stored.session !== session)
    return <div className="empty">Opening firm…</div>;
  const { w } = stored,
    denied = locked(w),
    entries = denied ? [] : w.entries;
  const today = day(),
    state = firmState(entries, today);
  const {
    system,
    evaluation,
    due,
    stale,
    open,
    pending,
    conflicts,
    risks,
    independence,
    inspections,
    monitoring,
    heads,
  } = state;
  const by = session?.name ?? localName,
    required = independence.filter((x) => x.needed).length;
  const director = canWrite(w.role, "System");
  const evaluationStatus = conflicts.length
    ? "Resolve conflicts"
    : stale
      ? "Reassess"
      : !evaluation
        ? "Not evaluated"
        : evaluation.data.conclusion;
  function start(e: Edit) {
    setEdit(e);
    setError("");
    configure(false);
  }
  function go(t: Tab) {
    setTab(t);
    setEdit(undefined);
    setError("");
    configure(false);
  }
  function revise(e: Entry): Edit {
    const d = e.data;
    return {
      kind: d.kind,
      target: e.target,
      person: d.kind === "Confirmation" ? d.person : undefined,
      finding:
        d.kind === "Remediation"
          ? entries.find((x) => x.id === d.finding)
          : undefined,
    };
  }
  function action(e: Entry) {
    if (!canWrite(w.role, e.data.kind)) return null;
    return (
      <button onClick={() => start(revise(e))}>
        {heads.get(e.target)!.length > 1 ? "Reconcile" : "Revise"}
      </button>
    );
  }
  function add(kind: Kind, label: string, disabled = false) {
    return (
      <button
        className="primary"
        disabled={disabled}
        onClick={() => start({ kind })}
      >
        <Plus />
        {label}
      </button>
    );
  }
  function group(e: Entry) {
    return (
      <div className="group" key={e.id}>
        <div className="firmRow">
          <b>
            {e.data.kind === "Risk"
              ? e.data.area
              : e.data.kind === "Monitoring"
                ? e.data.activity
                : titles[e.data.kind]}
          </b>
          {action(e)}
        </div>
        <Details entry={e} />
      </div>
    );
  }
  const overview = (
    <>
      <div className="firmStats">
        <button onClick={() => go("Evaluation")}>
          <CalendarDays />
          <small>
            {due && due < today ? "Evaluation overdue" : "Evaluation due"}
          </small>
          <b>{due ?? "Set up system"}</b>
        </button>
        <button onClick={() => go("Independence")}>
          <ShieldCheck />
          <small>Independence</small>
          <b>{required ? required + " to follow up" : "Up to date"}</b>
        </button>
        <button onClick={() => go("Monitoring")}>
          <ClipboardCheck />
          <small>Open actions</small>
          <b>
            {open.length} · {pending.length} overdue
          </b>
        </button>
      </div>
      <div className="group">
        <div className="firmRow">
          <h3>Responsibilities</h3>
          {system && action(system)}
        </div>
        {system && (
          <>
            <dl>
              {(
                ["accountable", "operations", "ethics", "monitor"] as const
              ).map((k, i) => (
                <div key={k}>
                  <dt>
                    {
                      [
                        "Accountable leader",
                        "Operations",
                        "Independence",
                        "Monitoring and remediation",
                      ][i]
                    }
                  </dt>
                  <dd>{system.data[k]}</dd>
                </div>
              ))}
            </dl>
            <Details entry={system} />
          </>
        )}
      </div>
      <div className="group">
        <div className="firmRow">
          <h3>Quality system</h3>
          <button onClick={() => go("Evaluation")}>View evaluation</button>
        </div>
        <p>
          {evaluationStatus}
          {due && due <= today ? " · Annual evaluation due" : ""}
        </p>
        <p>
          {risks.length} quality {risks.length === 1 ? "risk" : "risks"} ·{" "}
          {monitoring.length} monitoring{" "}
          {monitoring.length === 1 ? "activity" : "activities"} ·{" "}
          {inspections.filter((i) => i.needed).length} inspection gaps
        </p>
      </div>
      {open.length > 0 && (
        <div className="group">
          <h3>Remedial actions</h3>
          {open
            .slice()
            .sort((a, b) =>
              a.data.remedy!.due.localeCompare(b.data.remedy!.due),
            )
            .map((e) => (
              <button
                className="firmAction"
                key={e.id}
                onClick={() => go("Monitoring")}
              >
                <span>
                  {e.data.remedy!.action}
                  <small>
                    {e.data.remedy!.owner} · {e.data.impact}
                  </small>
                </span>
                <span>
                  {e.data.remedy!.due < today ? "Overdue " : "Due "}
                  {e.data.remedy!.due}
                </span>
              </button>
            ))}
        </div>
      )}
    </>
  );
  return (
    <div
      className="content firm quality"
      key={settings ? "settings" : edit ? "edit" : tab}
    >
      <div className="firmRow">
        <div>
          <small>ASQM 1 · {session ? session.firm : "Standalone"}</small>
          <h2>{system?.data.firm || "Firm quality management"}</h2>
        </div>
        <button
          onClick={() => {
            configure(!settings);
            setError("");
          }}
          disabled={!!edit}
        >
          {session ? <Cloud /> : <HardDrive />}
          {settings ? "Close" : "Workspace"}
        </button>
      </div>
      <small>
        {by} ·{" "}
        {session
          ? (w.role ?? "Reconnect") +
            " · " +
            (sync || "Connecting…") +
            (!denied && w.entries.length > w.cursor
              ? " · " + (w.entries.length - w.cursor) + " pending"
              : "")
          : "Self-declared local identity"}
      </small>
      {error && <p role="alert">{error}</p>}
      {settings ? (
        <div>
          <form
            className="group"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              attempt(async () =>
                change(
                  await connectFirm(
                    String(data.get("url")),
                    String(data.get("firm")),
                    String(data.get("token")),
                  ),
                ),
              );
            }}
          >
            <h3>Connect to a firm</h3>
            <p>
              Opens a separate workspace. Standalone records stay on this
              device. Sync runs while Firm quality is open.
            </p>
            <label>
              Firm server
              <input
                type="url"
                name="url"
                required
                defaultValue={
                  session?.origin ??
                  (location.protocol.startsWith("http") ? location.origin : "")
                }
              />
            </label>
            <label>
              Firm ID
              <input name="firm" required defaultValue={session?.firm} />
            </label>
            <label>
              Quality account token
              <input type="password" name="token" autoComplete="off" required />
            </label>
            <button className="primary">Connect to firm</button>
            {session && (
              <button type="button" onClick={() => change(null)}>
                Return to standalone
              </button>
            )}
          </form>
          {!denied && (
            <div className="group">
              <h3>Firm records</h3>
              <p>
                These exports are unencrypted and contain confidential firm
                information. Client backups exclude these records.
              </p>
              {!!entries.length && (
                <div className="qActions">
                  <button
                    onClick={() =>
                      attempt(async () =>
                        download(
                          "Firm-quality.json",
                          new TextEncoder().encode(backup(entries)),
                        ),
                      )
                    }
                  >
                    Back up firm
                  </button>
                  <button
                    onClick={() =>
                      attempt(async () =>
                        download(
                          "Firm-quality.xlsx",
                          await firmBook(entries, today, first, limit),
                        ),
                      )
                    }
                  >
                    Export firm Excel
                  </button>
                </div>
              )}
              {!session && !entries.length && (
                <label>
                  Restore firm backup
                  <input
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file)
                        attempt(async () => {
                          await restoreFirm(file);
                          go("Overview");
                        });
                    }}
                  />
                </label>
              )}
            </div>
          )}
        </div>
      ) : denied ? (
        <div className="group">
          <p>Firm access expired. Reconnect to verify your permissions.</p>
          <button onClick={() => configure(true)}>Reconnect</button>
        </div>
      ) : edit?.kind === "Methodology" ? (
        <EditionEditor
          state={state}
          today={today}
          by={by}
          target={edit.target}
          close={() => setEdit(undefined)}
          submit={(e) => record(session, e)}
        />
      ) : edit ? (
        <FirmForm
          edit={edit}
          state={state}
          by={by}
          today={today}
          close={() => setEdit(undefined)}
          submit={(raw) => record(session, raw)}
        />
      ) : (
        <>
          {!!conflicts.length && (
            <div className="group">
              <h3>Conflicting changes</h3>
              <p>Review both versions before making a new evaluation.</p>
              {conflicts.map((list) => (
                <div key={list[0].target}>
                  <div className="firmRow">
                    <b>{titles[list[0].data.kind]}</b>
                    {action(list[0])}
                  </div>
                  {list.map((e) => (
                    <Details key={e.id} entry={e} />
                  ))}
                </div>
              ))}
            </div>
          )}
          {!entries.length ? (
            <div className="group firmWelcome">
              <Building2 />
              <h3>Set up your firm’s quality system</h3>
              <p>
                Assign responsibilities, document policies and plan annual
                monitoring. Track risks, inspect completed engagements and
                evaluate the system across the firm.
              </p>
              <p>
                These records stay separate from client engagements. Use
                Workspace to connect to a team or restore a backup.
              </p>
              {director ? (
                add("System", "Set up system")
              ) : (
                <p>A director must set up the system first.</p>
              )}
            </div>
          ) : (
            system && (
              <>
                <nav aria-label="Firm records">
                  {tabs.map((t) => (
                    <button
                      key={t}
                      aria-pressed={t === tab}
                      onClick={() => go(t)}
                    >
                      {t}
                    </button>
                  ))}
                </nav>
                {tab === "Methodology" ? (
                  <>
                    <div className="firmRow">
                      <h3>Audit methodology</h3>
                      {add("Methodology", "New methodology")}
                    </div>
                    <p>
                      Draft up to eight supplemental procedures for one area.
                      After independent approval, export the edition for
                      Planning. Creating a new draft stops distribution of the
                      previous edition here. Existing engagement files keep
                      their original procedures.
                    </p>
                    {select(state.current, "Methodology")
                      .filter((e) => heads.get(e.target)?.length === 1)
                      .map((e) => (
                        <EditionPanel
                          key={e.id}
                          entry={e}
                          read={async () => {
                            const { w: latest } = await loadFirm(session);
                            if (
                              locked(latest) ||
                              (session &&
                                latest.cursor !== latest.entries.length)
                            )
                              throw Error(
                                "Reconnect and sync pending changes before exporting.",
                              );
                            return approvedEdition(latest.entries, e.id, day());
                          }}
                          state={state}
                          by={by}
                          today={today}
                          director={director}
                          pending={!!session && entries.length !== w.cursor}
                          revise={() => start(revise(e))}
                          submit={(raw) => record(session, raw)}
                        />
                      ))}
                  </>
                ) : tab === "Staffing" ? (
                  <>
                    <div className="firmRow">
                      <h3>Capacity and budget</h3>
                      {add("Assignment", "Schedule staff")}
                    </div>
                    <p>
                      Use synthetic job references only. Overlaps use inclusive
                      dates. Fees use recorded hours and the entered hourly
                      rate. Review independence separately.
                    </p>
                    <Staffing
                      {...{
                        entries,
                        group,
                        first,
                        limit,
                        windowStart,
                        capacityLimit,
                        today,
                      }}
                    />
                  </>
                ) : tab === "Overview" ? (
                  overview
                ) : tab === "Quality risks" ? (
                  <>
                    <div className="firmRow">
                      <h3>Quality risks and responses</h3>
                      {add("Risk", "Add risk")}
                    </div>
                    <p>
                      Assess how and why risks could arise. Record the response
                      and evidence of its operation.
                    </p>
                    <details>
                      <summary>Review coverage by component</summary>
                      {areas.map((area) => (
                        <p key={area}>
                          {area} ·{" "}
                          {risks.filter((e) => e.data.area === area).length}
                        </p>
                      ))}
                      <small>
                        Counts help identify gaps. Assess the objectives and
                        responses for your own circumstances.
                      </small>
                    </details>
                    {risks.map(group)}
                  </>
                ) : tab === "Independence" ? (
                  <>
                    <h3>Annual independence confirmations</h3>
                    <p>
                      Check the roster against all personnel required to be
                      independent.
                    </p>
                    {independence.map(({ person, record: e, due, needed }) => (
                      <div className="group" key={person}>
                        <div className="firmRow">
                          <b>{person}</b>
                          <button
                            onClick={() =>
                              start({
                                kind: "Confirmation",
                                person,
                                target: e?.target,
                              })
                            }
                          >
                            Record confirmation
                          </button>
                        </div>
                        <p>
                          {e?.data.status ?? "Missing"}
                          {needed ? " · Follow up" : ""}
                          {due ? " · Anniversary " + due : ""}
                        </p>
                        {e && <Details entry={e} />}
                      </div>
                    ))}
                  </>
                ) : tab === "Monitoring" ? (
                  <>
                    <div className="firmRow">
                      <h3>Monitoring and remediation</h3>
                      {add("Monitoring", "Add activity", !risks.length)}
                    </div>
                    {!risks.length && (
                      <p>
                        Add a quality risk first to link the monitoring
                        activity.
                      </p>
                    )}
                    <div className="group">
                      <h3>Completed engagement inspections</h3>
                      <p>Firm cycle · {system.data.cycle} years</p>
                      {inspections.map((i) => (
                        <p key={i.partner}>
                          {i.partner} ·{" "}
                          {i.last
                            ? "Last " + i.last + " · Due " + i.due
                            : "No inspection recorded"}
                          {i.needed ? " · Follow up" : ""}
                        </p>
                      ))}
                    </div>
                    {monitoring.map((e) => {
                      const r = e.data.remedy,
                        follow = select(state.current, "Remediation").find(
                          (f) => f.data.finding === e.id,
                        );
                      return (
                        <div key={e.id} className="group">
                          <div className="firmRow">
                            <b>{e.data.activity}</b>
                            {action(e)}
                          </div>
                          <Details entry={e} />
                          <p>{e.data.impact}</p>
                          {!risks.some((r) => r.id === e.data.riskId) && (
                            <p>
                              Risk revised or in conflict. Check this activity
                              against the updated assessment.
                            </p>
                          )}
                          {r && (
                            <>
                              <p>
                                {r.action} · {r.owner} · Due {r.due}
                              </p>
                              {follow && <Details entry={follow} />}
                              <button
                                onClick={() =>
                                  start({
                                    kind: "Remediation",
                                    finding: e,
                                    target: follow?.target,
                                  })
                                }
                              >
                                Assess remediation
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </>
                ) : tab === "Evaluation" ? (
                  <>
                    <div className="group">
                      <div className="firmRow">
                        <h3>Annual evaluation</h3>
                        {director && (
                          <button
                            className="primary"
                            disabled={!!conflicts.length}
                            onClick={() =>
                              start({
                                kind: "Evaluation",
                                target: evaluation?.target,
                              })
                            }
                          >
                            Evaluate system
                          </button>
                        )}
                      </div>
                      <p>
                        {evaluationStatus} · Due {due}
                      </p>
                      {evaluation && <Details entry={evaluation} />}
                      <p>
                        {system.data.accountable} is accountable for this
                        conclusion. Assess the system at least annually and
                        document the basis for any exceptions and corrective
                        action.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <h3>Revision history</h3>
                    {entries
                      .slice()
                      .reverse()
                      .map((e) => (
                        <div key={e.id}>
                          <small>
                            {titles[e.data.kind]} ·{" "}
                            {state.current.includes(e)
                              ? "Current"
                              : "Superseded"}
                          </small>
                          <Details entry={e} />
                        </div>
                      ))}
                  </>
                )}
              </>
            )
          )}
        </>
      )}
    </div>
  );
}

import { weeklyPlan } from "./capacity";
import { decimal, money } from "./core";
function Staffing({
  entries,
  group,
  first,
  limit,
  windowStart,
  capacityLimit,
  today,
}: {
  entries: Entry[];
  group: (e: Entry) => React.ReactNode;
  first: string;
  limit: string;
  windowStart: (v: string) => void;
  capacityLimit: (v: string) => void;
  today: string;
}) {
  const [attention, filter] = useState(false);
  const state = firmState(entries, today);
  let plan;
  try {
    plan = weeklyPlan(entries, today, first, limit);
  } catch (err) {
    plan = err instanceof Error ? err.message : "Check the planning window.";
  }
  return (
    <>
      <section className="firmPlanner" aria-label="Weekly planning">
        <div className="oaRuleFields">
          <label>
            Seven days from
            <input
              type="date"
              value={first}
              onChange={(e) => windowStart(e.target.value)}
            />
          </label>
          <label>
            Capacity per person (hours)
            <input
              inputMode="decimal"
              value={limit}
              onChange={(e) => capacityLimit(e.target.value)}
            />
          </label>
        </div>
        {typeof plan === "string" ? (
          <p role="alert">{plan}</p>
        ) : (
          <>
            <p>
              Budgets are spread across weekdays. Weekend-only bookings fall on
              their first date. Pending bookings reserve hours. Negative
              balances indicate overbooking.
            </p>
            <div className="firmMeasures">
              <div>
                Over capacity
                <strong>
                  {plan.people.filter((v) => v.remaining < 0n).length} of{" "}
                  {plan.people.length}
                </strong>
              </div>
              <div>
                Allocations to check
                <strong>
                  {plan.rows.filter((v) => v.checks.length > 0).length}
                </strong>
              </div>
              <div>
                Overdue quality actions<strong>{state.pending.length}</strong>
              </div>
            </div>
            {state.conflicts.length > 0 && (
              <p role="alert">
                Reconcile {state.conflicts.length} firm conflicts. Totals
                exclude {plan.conflicts} unresolved assignments.
              </p>
            )}
            {state.stale && (
              <p role="status">
                Reassess the quality evaluation against the current register.
              </p>
            )}
            {plan.people.length ? (
              <div className="oaTable" tabIndex={0}>
                <table aria-label="Weekly capacity">
                  <thead>
                    <tr>
                      <th>Staff member</th>
                      <th>Proceed</th>
                      <th>Pending</th>
                      <th>Hours left</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.people.map((p) => (
                      <tr key={p.person}>
                        <td>{p.person}</td>
                        <td>{decimal(p.confirmed)}</td>
                        <td>{decimal(p.pending)}</td>
                        <td>
                          <strong>{decimal(p.remaining)}</strong>
                          {p.remaining < 0n && " · Over capacity"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No active allocations in these seven days.</p>
            )}
            {plan.people.length > 0 && (
              <details>
                <summary>Daily hours through {plan.dates[6]}</summary>
                <div className="oaTable" tabIndex={0}>
                  <table aria-label="Daily hours">
                    <thead>
                      <tr>
                        <th>Staff member</th>
                        {plan.dates.map((date) => (
                          <th key={date}>{date.slice(5)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {plan.people.map((p) => (
                        <tr key={p.person}>
                          <td>{p.person}</td>
                          {p.days.map((h, i) => (
                            <td key={i}>{decimal(h)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            <h3>All active jobs</h3>
            <p>
              Median hours used ·{" "}
              {plan.median === null
                ? "No active jobs"
                : decimal(plan.median) + "%"}{" "}
              across this register. Fees are indicative AUD amounts. Totals
              include pending assignments for their entire term.
            </p>
            <div className="oaTable" tabIndex={0}>
              <table aria-label="Job comparison">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Budget</th>
                    <th>Actual</th>
                    <th>Hours left</th>
                    <th>Used</th>
                    <th>Budget fees</th>
                    <th>Actual fees</th>
                    <th>Fees left</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.jobs.map((v) => (
                    <tr key={v.reference}>
                      <td>{v.reference}</td>
                      <td>{decimal(v.budget)}</td>
                      <td>{decimal(v.hours)}</td>
                      <td>{decimal(v.budget - v.hours)}</td>
                      <td>{decimal(v.usage)}%</td>
                      <td>{money(v.budgetFees)}</td>
                      <td>{money(v.fees)}</td>
                      <td>{money(v.budgetFees - v.fees)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Export firm Excel includes the current planning window. The dates
              and capacity setting stay in this view.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={attention}
                onChange={(e) => filter(e.target.checked)}
              />
              Only allocations to check
            </label>
            {plan.rows
              .filter((r) => !attention || r.checks.length)
              .map(({ e, checks, confirmation, expires }) => (
                <section key={e.id}>
                  <h4>
                    {e.data.reference} · {e.data.person} · {e.data.decision}
                  </h4>
                  {checks.length > 0 && (
                    <p role="status">{checks.join(" · ")}</p>
                  )}
                  {confirmation && (
                    <small>
                      Confirmation due {expires} · {confirmation}
                    </small>
                  )}
                  {group(e)}
                </section>
              ))}
          </>
        )}
      </section>
    </>
  );
}
