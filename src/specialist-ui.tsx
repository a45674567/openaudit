import { useState } from "react";
import type { Append } from "./audit";
import { hash } from "./bytes";
import type { Event } from "./core";
import { sheet } from "./files";
import { answer, inspectSchedule, type Practice } from "./specialist-tests";
import {
  replayKey,
  replaySpecialist,
  specialistRecord,
  type ScheduleData,
} from "./specialist-review";
export const prompts: Record<Practice, string> = {
  SMSF: "Trustee status, pension period, member eligibility and rounding basis",
  "Review engagement": "Enquiries, corroboration and limits of the expectation",
  "Agreed-upon procedures":
    "Intended users, agreed steps and factual reporting limits",
  "Internal audit": "Control objective, population and action owner",
  Sustainability: "Reporting boundary, factor source and unit conversion",
};
type Answer = NonNullable<ScheduleData["followUp"]>["answers"][number];
export function Observations({
  tests,
  answers,
  update,
}: {
  tests: ReturnType<typeof inspectSchedule>;
  answers: Answer[];
  update?: (answers: Answer[]) => void;
}) {
  const [query, search] = useState(""),
    [filter, select] = useState(
      tests.some((t) => t.flagged) ? "Exceptions" : "All",
    ),
    [offset, move] = useState(0),
    [message, say] = useState("");
  const indexed = new Map(answers.map((a) => [a.reference, a]));
  const included = tests.filter(
    (t) =>
      (filter === "All" ||
        (t.flagged &&
          (filter === "Exceptions" || !indexed.has(t.reference)))) &&
      t.reference.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const index = Math.max(0, Math.min(offset, included.length - 1)),
    item = included[index],
    saved = item && indexed.get(item.reference);
  const flags = tests.filter((t) => t.flagged).length;
  return (
    <section className="specialRows">
      <p>
        {flags} flagged in {tests.length} observations ·{" "}
        {flags - answers.length} pending ·{" "}
        {answers.filter((a) => a.outcome === "Escalated").length} escalated
      </p>
      <div className="oaRuleFields">
        <label>
          Observation set
          <select
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              move(0);
              say("");
            }}
          >
            {["Exceptions", "Pending", "All"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Find reference
          <input
            value={query}
            type="search"
            onChange={(e) => {
              search(e.target.value);
              move(0);
              say("");
            }}
          />
        </label>
      </div>
      <div className="oaTools">
        <button type="button" disabled={!index} onClick={() => move(index - 1)}>
          Previous observation
        </button>
        {item ? index + 1 : 0} of {included.length}
        <button
          type="button"
          disabled={index + 1 >= included.length}
          onClick={() => move(index + 1)}
        >
          Next observation
        </button>
      </div>
      {item && (
        <div key={item.reference}>
          <h4>
            {item.reference} · Row {item.line} ·{" "}
            {item.flagged ? (saved?.outcome ?? "Pending") : "Within criteria"}
          </h4>
          <div className="oaTable" tabIndex={0}>
            <table aria-label="Specialist calculation">
              <thead>
                <tr>
                  {[
                    "Quantity",
                    "Rate",
                    "Expected",
                    "Observed",
                    "Difference",
                  ].map((v) => (
                    <th key={v}>{v}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {[
                    item.quantity,
                    item.rate,
                    item.expected,
                    item.observed,
                    item.difference,
                  ].map((v, i) => (
                    <td key={i}>{v}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          {update && item.flagged ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = answer.safeParse({
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                  reference: item.reference,
                });
                if (!data.success)
                  return say(
                    "Enter a disposition, evidence and reason for this observation.",
                  );
                indexed.set(item.reference, data.data);
                update([...indexed.values()]);
                say(
                  "Recorded " +
                    item.reference +
                    ". Save specialist results to keep the responses.",
                );
              }}
            >
              <div className="oaRuleFields">
                <label>
                  Exception outcome
                  <select
                    name="outcome"
                    required
                    defaultValue={saved?.outcome ?? ""}
                  >
                    <option value="">Choose…</option>
                    <option>Explained</option>
                    <option>Escalated</option>
                  </select>
                </label>
                <label>
                  Supporting reference
                  <input
                    name="evidence"
                    required
                    maxLength={500}
                    defaultValue={saved?.evidence}
                  />
                </label>
              </div>
              <label>
                Reason and next action
                <textarea
                  name="reason"
                  rows={2}
                  required
                  maxLength={500}
                  defaultValue={saved?.reason}
                />
              </label>
              <button>Record observation</button>
            </form>
          ) : (
            saved && (
              <p>
                {saved.evidence} · {saved.reason}
              </p>
            )
          )}
        </div>
      )}
      <p role="status">{message}</p>
    </section>
  );
}

export function SpecialistDetails({ data }: { data: ScheduleData }) {
  return (
    <details className="group">
      <summary>Specialist evidence · {data.practice}</summary>
      <p>
        Prepared by {data.followUp?.by} · {data.units} · {data.criteria}
      </p>
      <p>{data.followUp?.context}</p>
      <p>
        {data.owner} · {data.due} · {data.response}
      </p>
      <p>Source SHA-256 {data.hash}</p>
      <Observations
        tests={inspectSchedule(data.practice, data.rows)}
        answers={data.followUp?.answers ?? []}
      />
    </details>
  );
}

export function SpecialistApproval({
  entry,
  append,
}: {
  entry: Event;
  append: Append;
}) {
  const [checked, confirm] = useState<ReturnType<typeof replaySpecialist>>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const d = specialistRecord(entry)!;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!checked || busy) return;
        const text = String(
          new FormData(e.currentTarget).get("scope") ?? "",
        ).trim();
        if (!text) return;
        wait(true);
        try {
          await append(
            { kind: "review", revision: entry.id, text },
            entry.target,
            [],
            undefined,
            [],
            { [replayKey]: checked },
          );
        } finally {
          wait(false);
        }
      }}
    >
      <p>
        Inspect the responses and escalation decisions. Reperform this schedule
        using the retained listing before approving the revision.
      </p>
      <label>
        Original specialist listing
        <input
          type="file"
          accept=".csv,.xlsx"
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            confirm(undefined);
            warn("");
            if (!f) return;
            wait(true);
            try {
              confirm(
                replaySpecialist(
                  d,
                  await sheet(f),
                  await hash(new Uint8Array(await f.arrayBuffer())),
                ),
              );
            } catch (err) {
              warn(err instanceof Error ? err.message : String(err));
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {checked && (
        <>
          <p role="status">
            Reperformed {checked.count} observations · {checked.flagged} flagged
            · {checked.escalated} escalated
          </p>
          <label>
            Extent and outcome of review
            <textarea name="scope" required maxLength={5000} />
          </label>
        </>
      )}
      <button className="primary" disabled={!checked || busy}>
        Approve specialist revision
      </button>
    </form>
  );
}
