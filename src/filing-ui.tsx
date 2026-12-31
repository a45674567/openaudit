import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarDays, Archive, ShieldCheck, LockKeyhole } from "lucide-react";
import { ZodError } from "zod";
import type { Event } from "./core";
import { linkedReturn } from "./group";
import { readiness } from "./audit";
import { identity } from "./quality";
import {
  deadline,
  filingState,
  makeFiling,
  minimumRetention,
  permitted,
  verifyFiling,
} from "./filing";
import { kinds, type RecordData } from "./filing-schema";
import { heldEvents, save, sync, type Connection } from "./store";
import { download } from "./files";

const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
function description(e: Event) {
  const p = e.payload;
  const label =
    p.kind === "doc"
      ? p.value.name
      : p.kind === "row"
        ? p.value.invoice
        : p.kind === "filing" && p.record.stage === "Addendum"
          ? p.record.change
          : "title" in p
            ? p.title
            : "area" in p
              ? p.area
              : "source" in p
                ? p.source
                : "";
  return [p.kind, String(label).slice(0, 75), e.by, e.id.slice(0, 8)]
    .filter(Boolean)
    .join(" · ");
}
const labels: Record<string, string> = {
  reference: "External report reference",
  policy: "Applicable requirements and firm retention policy",
  index: "File index, cross-references and administrative checks",
  custody: "Archive location, custody and backup verification",
  late: "Reason for delay and action taken, including escalation",
  reason: "Specific reason and circumstances",
  change: "Clarification or addition to the file",
  procedures: "New or additional procedures performed",
  evidence: "Evidence obtained and where it is held",
  conclusion: "Conclusions reached",
  impact: "Effect on the report and action taken",
  extent: "Extent of review, evidence checked and conclusion",
  retainUntil: "Retain through",
  groupDate: "Group report date",
  days: "Assembly target in days",
  corporations: "Corporations Act applies",
  report: "Report revision",
  checkpoint: "Completion assessment",
  clearance: "Partner clearance",
  complete: "Assembly checks complete",
  preserved: "Originals preserved",
  respondsTo: "Responds to review",
  addition: "Addendum reviewed",
  source: "Source revision",
};
function History({ e }: { e: Event }) {
  const p = e.payload;
  if (p.kind !== "filing") return null;
  const r = p.record;
  const details = Object.entries(r).flatMap(([k, v]) =>
    k === "exceptional" && v ? Object.entries(v) : [[k, v]],
  );
  return (
    <details className="qRecord">
      <summary>
        {r.stage} · {p.date} · {e.by}
        {"outcome" in r ? " · " + r.outcome : ""}
      </summary>
      <small>
        Recorded {e.at} · {e.id}
      </small>
      {details
        .filter(([k, v]) => k !== "stage" && v !== null && v !== "")
        .map(([k, v]) => (
          <p key={k}>
            <small>{labels[k] || k}</small>
            {typeof v === "boolean" ? (v ? "Yes" : "No") : String(v)}
          </p>
        ))}
      <small>
        {p.previous ? "Previous record" : "Original file"} · {p.digest}
      </small>
    </details>
  );
}
type Args = {
  events: Event[];
  actor: string;
  role?: string;
  connection: Connection | null;
  open: (name: string) => void;
};
export function FilingDesk({ events, actor, role, connection, open }: Args) {
  const a = useMemo(() => readiness(events), [events]),
    s = useMemo(() => filingState(events), [events]);
  const eng = events[0].eng;
  const held = useLiveQuery(() => heldEvents(eng), [eng]);
  const report = a.quality.report;
  const expected =
    report?.payload.kind === "report"
      ? (report.payload.otherInformation?.documents.filter(
          (d) => !d.received,
        ) ?? [])
      : [];
  const [followUp, selectFollowUp] = useState("");
  const annualDocument = expected.find((d) => d.id === followUp);
  const reportDate =
    report?.payload.kind === "report" ? report.payload.reportDate : "";
  const partner = a.quality.planEvent?.by;
  const manager = permitted(role, "Report") && partner === actor;
  const [stage, setStage] = useState<RecordData["stage"]>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [stamp, setStamp] = useState(""),
    [date, setDate] = useState(today),
    [corp, setCorp] = useState(true),
    [group, setGroup] = useState(""),
    [days, setDays] = useState(60);
  const [exceptional, setExceptional] = useState(false),
    [action, setAction] = useState("Extend");
  const [base, setBase] = useState("");
  const returned = s.returned?.payload.record;
  const source =
    returned?.stage === "Review"
      ? s.chain.find((e) => e.id === returned.addition)
      : undefined;
  const prior =
    source?.payload.record.stage === "Addendum"
      ? source.payload.record
      : undefined;
  const min = reportDate
    ? minimumRetention(reportDate, corp, group.length === 10 ? group : null)
    : "";
  const target =
    s.due ||
    (reportDate
      ? deadline(reportDate, days >= 1 && days <= 60 ? days : 60)
      : "");
  const current = () => s.last?.id || a.signed[0]?.id || "";
  const blocked = !!role && !connection;
  useEffect(() => {
    let active = true;
    setStamp("");
    if (s.first)
      verifyFiling(events)
        .then((d) => {
          if (active) setStamp(d || "");
        })
        .catch((err) => {
          if (active) setError(String(err));
        });
    return () => {
      active = false;
    };
  }, [events]);
  function start(k: RecordData["stage"], annualId = "") {
    selectFollowUp(annualId);
    setStage(k);
    setError("");
    setDate(today());
    setAction("Extend");
    setExceptional(!!annualId || prior?.type === kinds[1]);
    setBase(current());
  }
  function notes(...keys: string[]) {
    return keys.map((k) => (
      <label key={k}>
        {labels[k]}
        <textarea
          name={k}
          maxLength={annualDocument && k === "reason" ? 4600 : 5000}
          required
        />
      </label>
    ));
  }
  async function submit(f: FormData) {
    setBusy(true);
    setError("");
    const val = (k: string) => String(f.get(k) ?? "");
    try {
      if (!stage || current() !== base)
        throw Error(
          "The file has changed. Reopen this form and compare the latest records.",
        );
      let r: RecordData;
      switch (stage) {
        case "Report":
          r = {
            stage,
            report: report!.id,
            reference: val("reference"),
            checkpoint: a.signed[0].id,
            clearance: a.quality.head!.id,
            days,
            groupDate: group || null,
            corporations: corp,
            retainUntil: val("retainUntil"),
            policy: val("policy"),
          };
          break;
        case "Assembly":
          if (!f.has("complete") || !f.has("preserved"))
            throw Error("Confirm both checks.");
          r = {
            stage,
            index: val("index"),
            custody: val("custody"),
            late: val("late"),
            complete: true,
            preserved: true,
          };
          break;
        case "Addendum":
          r = {
            stage,
            source:
              prior?.source ??
              (annualDocument && report ? report.id : val("source")),
            type: kinds[exceptional ? 1 : 0],
            reason: annualDocument
              ? "ASA 720 · " +
                annualDocument.title +
                " (" +
                annualDocument.id +
                ") · " +
                val("reason")
              : val("reason"),
            change: val("change"),
            respondsTo: s.returned?.id ?? null,
            exceptional: exceptional
              ? {
                  procedures: val("procedures"),
                  evidence: val("evidence"),
                  conclusion: val("conclusion"),
                  impact: val("impact"),
                }
              : null,
          };
          break;
        case "Review":
          r = {
            stage,
            addition: s.pending!.id,
            extent: val("extent"),
            outcome:
              val("outcome") === "Accepted" ? "Accepted" : "Changes required",
          };
          break;
        case "Retention":
          r = {
            stage,
            action: action as "Extend" | "Place hold" | "Release hold",
            reason: val("reason"),
            retainUntil: action === "Extend" ? val("retainUntil") : s.until!,
          };
          break;
      }
      const e = await makeFiling(
        events,
        actor,
        stage === "Report" ? reportDate! : date,
        r,
      );
      if (role) {
        if (!connection) throw Error("Reconnect to your firm.");
        await sync(eng, connection, e);
      } else await save([e]);
      setStage(undefined);
    } catch (err) {
      setError(
        err instanceof ZodError
          ? err.issues.map((i) => i.message).join(" ")
          : String(err),
      );
    } finally {
      setBusy(false);
    }
  }
  const issue = <p role="alert">{error}</p>;
  const count = events.length - s.chain.length;
  const ready =
    (!a.quality.listed || a.quality.plan?.required) &&
    !!a.signed.length &&
    a.quality.status === "Cleared" &&
    reportDate;
  return (
    <div className="quality filing">
      <div className="heading">
        <h2>Audit file assembly</h2>
        <b className="riskStatus">{s.status}</b>
      </div>
      <div className="qSteps">
        <div>
          <CalendarDays />
          <small>Report date</small>
          <b>{reportDate || "Awaiting review"}</b>
        </div>
        <div>
          <Archive />
          <small>{s.lock ? "Assembled" : "Assembly target"}</small>
          <b>{s.lock?.payload.date || target || "Not set"}</b>
        </div>
        <div>
          <ShieldCheck />
          <small>{s.hold ? "Hold active" : "Retain through"}</small>
          <b>{s.until || "Not set"}</b>
        </div>
      </div>
      <p>
        {actor} · {role || "Self-declared identity"} · {count} original records
      </p>
      {blocked && <p>Reconnect to the firm to record a filing action.</p>}
      {held?.length ? (
        <div className="group">
          <h3>Unsubmitted offline edits</h3>
          <p>
            {held.length} edits arrived after the server froze the file. They
            remain on this device outside the retained file. Export the
            unencrypted records securely and assess whether to record an
            addendum.
          </p>
          {held.map((e) => (
            <p key={e.id}>{description(e)}</p>
          ))}
          <button
            onClick={() =>
              download(
                "Unsubmitted-edits.json",
                new TextEncoder().encode(JSON.stringify(held)),
              ).catch((e) => setError(String(e)))
            }
          >
            Export offline edits
          </button>
        </div>
      ) : null}
      {!stage && report && expected.length > 0 && (
        <section className="group">
          <h3>Other information expected at the report date</h3>
          <p>
            These are the original arrangements. Check filing history for later
            work.
          </p>
          {expected.map((d) => (
            <div className="firmRow" key={d.id}>
              <p>
                <strong>{d.title}</strong>
                <small>
                  {d.owner} · Follow up by {d.due}
                </small>
              </p>
              {s.first &&
                !s.pending &&
                !s.returned &&
                permitted(role, "Addendum") && (
                  <button
                    disabled={blocked}
                    onClick={() => start("Addendum", d.id)}
                  >
                    Record subsequent work
                  </button>
                )}
            </div>
          ))}
        </section>
      )}
      {!stage && error && issue}
      {stage ? (
        <form
          key={stage}
          className="group"
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
        >
          <div className="firmRow">
            <h3>{stage}</h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => setStage(undefined)}
            >
              Cancel
            </button>
          </div>
          {stage !== "Report" && (
            <label>
              Action date
              <input
                required
                type="date"
                name="date"
                min={s.last?.payload.date}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          )}
          {stage === "Report" && (
            <>
              <p>
                Use the date of the reviewed report for this simulation. This
                freezes ordinary edits and preserves the completion assessment.
                This action cannot be undone.
              </p>
              {notes("reference")}
              <label>
                Assembly target in days
                <input
                  name="days"
                  type="number"
                  required
                  min="1"
                  max="60"
                  value={days || ""}
                  onChange={(e) => setDays(Number(e.target.value))}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={corp}
                  onChange={(e) => setCorp(e.target.checked)}
                />
                Corporations Act section 307B applies
              </label>
              <label>
                Group report date, if applicable
                <input
                  name="group"
                  type="date"
                  value={group}
                  max="9899-12-31"
                  onChange={(e) => setGroup(e.target.value)}
                />
              </label>
              <p>
                Ordinary minimum of five years from the later applicable report.
                For Corporations Act files allow at least seven years from the
                audit report. Apply any longer requirement.
              </p>
              <label>
                Retain through
                <input
                  key={min}
                  type="date"
                  name="retainUntil"
                  required
                  min={min}
                  defaultValue={min}
                />
              </label>
              {notes("policy")}
              <label className="check">
                <input required type="checkbox" name="confirm" />I checked the
                report, completion assessment and all devices for outstanding
                work.
              </label>
            </>
          )}
          {stage === "Assembly" && (
            <>
              {notes("index", "custody")}
              {date > target && notes("late")}
              <label className="check">
                <input name="complete" type="checkbox" required />I completed
                the administrative checks and cross-references.
              </label>
              <label className="check">
                <input name="preserved" type="checkbox" required />I preserved
                the original file, evidence and reviewed additions.
              </label>
            </>
          )}
          {stage === "Addendum" && (
            <>
              {prior && source && s.returned ? (
                <>
                  <History e={source} />
                  <History e={s.returned} />
                  <p>
                    Respond to the review. The source and type are retained.
                  </p>
                </>
              ) : annualDocument && report ? (
                <>
                  <h3>Other information · {annualDocument.title}</h3>
                  <small>Report revision · {report.id}</small>
                  <p>
                    Record the receipt date, final version reference,
                    comparisons and investigation. Explain any correction,
                    governance escalation and steps to alert users, considering
                    legal obligations. Evaluate the impact on the financial
                    report and audit conclusions.
                  </p>
                </>
              ) : (
                <>
                  <label>
                    Source revision
                    <select name="source" required defaultValue="">
                      <option value="">Choose a record…</option>
                      {events
                        .filter(
                          (e) =>
                            e.payload.kind !== "filing" ||
                            e.payload.record.stage === "Addendum",
                        )
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {description(e)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Nature of change
                    <select
                      name="type"
                      onChange={(e) =>
                        setExceptional(e.target.value === kinds[1])
                      }
                    >
                      {kinds.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {notes("reason", "change")}
              {exceptional &&
                notes("procedures", "evidence", "conclusion", "impact")}
            </>
          )}
          {stage === "Review" && s.pending && (
            <>
              <History e={s.pending} />
              {notes("extent")}
              <label>
                Review outcome
                <select required name="outcome" defaultValue="">
                  <option value="">Choose…</option>
                  <option>Accepted</option>
                  <option>Changes required</option>
                </select>
              </label>
            </>
          )}
          {stage === "Retention" && (
            <>
              <label>
                Retention action
                <select
                  name="action"
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                >
                  <option>Extend</option>
                  <option>{s.hold ? "Release hold" : "Place hold"}</option>
                </select>
              </label>
              {action === "Extend" && (
                <label>
                  New retention end
                  <input
                    type="date"
                    name="retainUntil"
                    required
                    min={s.until}
                  />
                </label>
              )}
              {notes("reason")}
            </>
          )}
          {error && issue}
          <button disabled={blocked || busy} className="primary">
            {stage === "Report"
              ? "Freeze original work"
              : stage === "Assembly"
                ? "Lock final file"
                : "Save record"}
          </button>
        </form>
      ) : !s.first ? (
        <div className="group">
          <h3>Prepare for assembly</h3>
          {a.groupAudit.versions.some(
            (e) =>
              e.payload.kind === "group" &&
              e.payload.components.some((c) => linkedReturn(c)),
          ) && (
            <p role="status">
              {role
                ? "Recording the report date will recheck linked component returns on the firm server."
                : "Standalone copy · No firm server check of current component returns is available. Verify them independently."}
            </p>
          )}
          <p>
            Complete the work and record the reviewed report date before
            administrative assembly. No report is signed or issued here.
          </p>
          <div className="firmRow">
            <p>Proposed report · {a.reporting.status}</p>
            <button onClick={() => open("Reporting")}>View report</button>
          </div>
          <div className="firmRow">
            <p>Partner clearance · {a.quality.status}</p>
            <button onClick={() => open("Quality")}>View quality</button>
          </div>
          <div className="firmRow">
            <p>
              Completion assessment · {a.signed.length ? "Current" : "Required"}
            </p>
            <button onClick={() => open("Completion")}>View completion</button>
          </div>
          {a.quality.listed && !a.quality.plan?.required && (
            <p role="alert">
              Revise the quality plan to require independent review for the
              listed entity.
            </p>
          )}
          {ready && !manager && (
            <p>Only {partner} can record the report date.</p>
          )}
          <div className="qActions">
            <button
              className="primary"
              disabled={!ready || !manager || blocked}
              onClick={() => start("Report")}
            >
              Record report date
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="group">
            <div className="firmRow">
              <h3>
                {s.lock ? "Final file locked" : "Administrative assembly"}
              </h3>
              <LockKeyhole />
            </div>
            <p>
              {s.lock
                ? s.lock.payload.date > target
                  ? "Assembled after target. See recorded explanation."
                  : "Assembled within target."
                : today() > target
                  ? "Target passed. Explain any delay at assembly."
                  : "Complete indexing, checks and custody arrangements."}{" "}
              Original work is read-only.
            </p>
            {s.pending && (
              <>
                <p>Awaiting review by someone other than {s.pending.by}.</p>
                <History e={s.pending} />
              </>
            )}
            {s.returned && (
              <>
                <p>Changes requested. Submit a revised addendum.</p>
                <History e={s.returned} />
              </>
            )}
            <div className="qActions">
              {!s.lock && manager && (
                <button
                  className="primary"
                  disabled={blocked || !!s.pending || !!s.returned}
                  onClick={() => start("Assembly")}
                >
                  Complete assembly
                </button>
              )}
              {!s.pending && permitted(role, "Addendum") && (
                <button disabled={blocked} onClick={() => start("Addendum")}>
                  {s.returned ? "Revise addendum" : "Add addendum"}
                </button>
              )}
              {s.pending &&
                permitted(role, "Review") &&
                identity(actor) !== identity(s.pending.by) && (
                  <button disabled={blocked} onClick={() => start("Review")}>
                    Review addendum
                  </button>
                )}
            </div>
          </div>
          <div className="group">
            <div className="firmRow">
              <h3>Retention</h3>
              {manager && (
                <button disabled={blocked} onClick={() => start("Retention")}>
                  Manage retention
                </button>
              )}
            </div>
            <p>
              {s.hold
                ? "Hold active. Preserve the file until formally released."
                : s.until! < today()
                  ? "Retention period elapsed. Check other obligations before any external disposal."
                  : "Retain through " + s.until + "."}{" "}
              OpenAudit never deletes the file automatically.
            </p>
          </div>
        </>
      )}
      {s.first && (
        <div className="group">
          <h3>Filing history</h3>
          <p>Current SHA-256 fingerprint</p>
          <small>{stamp || "Checking…"}</small>
          {s.chain
            .slice()
            .reverse()
            .map((e) => (
              <History key={e.id} e={e} />
            ))}
        </div>
      )}
    </div>
  );
}
