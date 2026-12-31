import { useState } from "react";
import { current, type Event } from "./core";
import type { Append } from "./audit";
import { sourcesKey } from "./verification";
import { binderKey } from "./accounts";
import { recordCheck, replayCheck } from "./comparative-replay";
import {
  comparativeKey,
  comparativePaper,
  comparativeRecord,
  replayKey,
  type ComparativeReview,
} from "./comparative-review";
import type { Comparison } from "./continuity";
import type { Change } from "./restatement";
import { ShieldCheck } from "lucide-react";

export type ReviewContext = {
  events: Event[];
  actor: string;
  append: Append;
  disabled: boolean;
};

export function ComparativeDraft({
  data,
  entries,
  context,
  blocked,
  stale,
}: {
  data: Comparison;
  entries: Change[];
  context: ReviewContext;
  blocked: boolean;
  stale: boolean;
}) {
  const { events, actor, append, disabled } = context;
  const [busy, wait] = useState(false),
    [error, say] = useState(""),
    [saved, notify] = useState(false);
  const { heads } = current(events);
  const papers = [...heads.values()]
    .flat()
    .filter((e) => e.extensions?.[comparativeKey] !== undefined);
  const [choice, choose] = useState("");
  const previous =
    papers.length === 1 ? papers[0] : papers.find((e) => e.id === choice);
  const conflict = previous && heads.get(previous.target)?.length !== 1;
  if (disabled) return null;
  return (
    <div className="digitalFollowUp">
      <h3>Independent review</h3>
      <p>
        Save Adjustments.json separately and keep the prior snapshot. The
        reviewer needs both files. The workpaper records file fingerprints and
        revision links. It does not copy the previous engagement or the
        schedule.
      </p>
      {papers.length > 1 && (
        <label>
          Previous comparative workpaper
          <select value={choice} onChange={(e) => choose(e.target.value)}>
            <option value="">Choose a comparison</option>
            {papers.map((e) => (
              <option value={e.id} key={e.id}>
                {e.by} · {e.at.slice(0, 10)} · {e.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
      )}
      {saved ? (
        <p role="status">
          Comparative draft saved in Workpapers. Record your conclusion and
          submit for independent review.
        </p>
      ) : stale ? (
        <p role="alert">
          The engagement changed. Check both files again before saving.
        </p>
      ) : conflict ? (
        <p role="alert">
          Reconcile competing versions in Workpapers before retesting.
        </p>
      ) : (
        <button
          disabled={blocked || busy || (papers.length > 0 && !previous)}
          onClick={async () => {
            wait(true);
            say("");
            try {
              const record = await recordCheck(
                data,
                entries,
                actor,
                previous?.id,
              );
              await append(
                comparativePaper(record),
                previous?.target,
                previous ? [previous.id] : [],
                () => notify(true),
                [],
                {
                  [comparativeKey]: record,
                  [sourcesKey]: data.current.source,
                  [binderKey]: "Reporting",
                },
              );
            } catch (e) {
              say(
                e instanceof Error
                  ? e.message
                  : "Check the comparison and auditor name.",
              );
            } finally {
              wait(false);
            }
          }}
        >
          {previous ? "Save comparative retest" : "Save comparative workpaper"}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function CheckDetails({ record }: { record: ComparativeReview }) {
  return (
    <details className="accountsEditor">
      <summary>Comparative check · {record.checkedBy}</summary>
      <p>Current report · {record.report}</p>
      <p>Previous report · {record.prior}</p>
      <p>Prior snapshot SHA-256 · {record.snapshot}</p>
      <p>Canonical schedule SHA-256 · {record.schedule}</p>
      {record.previous && <p>Retest of · {record.previous}</p>}
    </details>
  );
}

export function ComparativeApproval({
  events,
  e,
  append,
}: {
  events: Event[];
  e: Event;
  append: Append;
}) {
  const [busy, wait] = useState(false),
    [error, say] = useState("");
  const record = comparativeRecord(e)!;
  const revision = JSON.stringify(events.map((v) => v.id).sort());
  const [review, show] = useState<
    Awaited<ReturnType<typeof replayCheck>> & { revision: string }
  >();
  const valid = review?.revision === revision ? review : undefined;
  function clear() {
    say("");
    show(undefined);
  }
  return (
    <form
      onSubmit={async (f) => {
        f.preventDefault();
        if (busy) return;
        const files = new FormData(f.currentTarget),
          text = String(files.get("scope") ?? "").trim();
        if (valid && !text) {
          say("Record the extent and outcome of your review.");
          return;
        }
        wait(true);
        say("");
        try {
          if (!valid) {
            const result = await replayCheck(
              events,
              files.get("snapshot") as File,
              files.get("adjustments") as File,
              record,
            );
            show({ ...result, revision });
            return;
          }
          await append(
            { kind: "review", revision: e.id, text },
            e.target,
            [],
            undefined,
            [],
            { [replayKey]: valid.receipt },
          );
        } catch (err) {
          say(
            err instanceof Error
              ? err.message
              : "Check the prior snapshot and schedule.",
          );
        } finally {
          wait(false);
        }
      }}
    >
      <p>
        Confirm both reports cover the same entity. Review the original files
        and evidence independently. Replay both files and inspect the changes
        before recording your decision.
      </p>
      <fieldset className="returnFiles" disabled={busy}>
        <label>
          Review prior snapshot
          <input
            type="file"
            name="snapshot"
            onChange={clear}
            required
            accept=".audit"
          />
        </label>
        <label>
          Review adjustments
          <input
            type="file"
            name="adjustments"
            onChange={clear}
            required
            accept=".json"
          />
        </label>
        {valid ? (
          <section aria-label="Comparative replay" className="accountsEditor">
            <p role="status">
              Replay matched · {valid.data.current.entity} ·{" "}
              {valid.data.prior.period} to {valid.data.current.period}
            </p>
            <p>
              {valid.data.link} · {valid.data.rows.length} lines checked ·{" "}
              {valid.data.exceptions} original differences
            </p>
            {valid.data.link === "Entity name only" && (
              <p role="alert">
                No rollover link. Confirm both reports cover the same entity.
              </p>
            )}
            {valid.entries.map((change) => (
              <details key={change.reference}>
                <summary>
                  {change.reference} · {change.type}
                </summary>
                <p>{change.reason}</p>
                <p>Evidence · {change.evidence}</p>
                {change.lines.map((line) => (
                  <p key={line.account}>
                    {line.account} · {line.amount} AUD
                  </p>
                ))}
                {change.effects.map((i) => {
                  const row = valid.data.rows[i];
                  return (
                    <p key={i}>
                      {row.group} · {row.label} ·{" "}
                      {row.previous?.amount ?? "Missing"} →{" "}
                      {row.comparative?.amount ?? "Missing"}
                    </p>
                  );
                })}
              </details>
            ))}
            <label>
              Extent and outcome of review
              <textarea name="scope" required maxLength={5000} />
            </label>
            <button className="primary">
              <ShieldCheck />
              Approve comparative revision
            </button>
          </section>
        ) : (
          <>
            {review && (
              <p role="alert">The engagement changed. Repeat the replay.</p>
            )}
            <button className="primary">
              {busy ? "Checking…" : "Replay comparison"}
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}
