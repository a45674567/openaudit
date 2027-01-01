import { identity } from "./quality";
import { Observations, prompts } from "./specialist-ui";
import {
  type ScheduleData,
  specialistRecord,
  replayMatches,
} from "./specialist-review";
import { reviewIssue } from "./standards";
import { useState } from "react";
import { paper } from "./pilot";
import type { Append } from "./audit";
import { binderKey } from "./accounts";

const programmes = {
  SMSF: [
    "Separate financial and compliance scopes. Verify trustee status, deed and relevant period requirements.",
    "Reconcile contributions, investment ownership, valuations and pension calculations to independent evidence.",
    "Evaluate potential contraventions against current reporting requirements and document escalation.",
  ],
  "Review engagement": [
    "Confirm the applicable review framework, independence and limited assurance objective.",
    "Enquire about unusual movements. Perform analytical procedures and investigate contradictory evidence.",
    "Assess limitations and document the basis for a limited assurance conclusion.",
  ],
  "Agreed-upon procedures": [
    "Identify intended users, subject matter, agreed terms and objective criteria.",
    "Record procedures exactly as agreed, including selection criteria and exceptions.",
    "Report factual findings individually without an assurance conclusion.",
  ],
  "Internal audit": [
    "Define the audit universe, risk priorities, mandate and governance reporting line.",
    "Walk through the control and test operation against the approved criteria.",
    "Record each issue, owner, agreed action, due date and follow-up evidence.",
  ],
  Sustainability: [
    "Identify reporting boundary, criteria, subject matter and assurance level.",
    "Trace selected activity data to source records and reperform factor and unit conversions.",
    "Assess measurement uncertainty, exclusions and presentation against applicable criteria.",
  ],
};
export function Specialist({
  events,
  actor,
  append,
  disabled,
}: {
  events: Event[];
  actor: string;
  append: Append;
  disabled: boolean;
}) {
  const [name, choose] = useState<keyof typeof programmes>("SMSF"),
    [message, say] = useState("");
  return (
    <details className="group">
      <summary>Specialist programmes</summary>
      <p>
        Use an isolated synthetic engagement for each exercise. Create
        individual draft workpapers. Specialist reports and statutory forms
        require separate professional work.
      </p>
      <label>
        Practice area
        <select
          value={name}
          onChange={(e) => {
            choose(e.target.value as typeof name);
            say("");
          }}
        >
          {Object.keys(programmes).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <Schedule key={name} {...{ name, events, actor, append, disabled }} />
      {programmes[name].map((step, i) => (
        <button
          className="doc"
          disabled={disabled}
          key={step}
          onClick={() =>
            append(
              paper(name + " · " + (i + 1), step),
              undefined,
              [],
              () => say("Step " + (i + 1) + " added to Workpapers."),
              [],
              { [binderKey]: name },
            )
          }
        >
          Add step {i + 1} · {step}
        </button>
      ))}
      <p role="status">{message}</p>
    </details>
  );
}

import {
  assignments,
  details,
  specialistKey,
  loadSchedule,
  inspectSchedule,
  type Practice,
} from "./specialist-tests";
import { hash } from "./bytes";
import { sheet, download } from "./files";
import { current, type Event } from "./core";
import { readiness } from "./audit";
import { wordDraft } from "./word";
function Schedule({
  name,
  events,
  actor,
  append,
  disabled,
}: {
  name: Practice;
  events: Event[];
  actor: string;
  append: Append;
  disabled: boolean;
}) {
  const [data, set] = useState<
      ReturnType<typeof loadSchedule> & { hash: string }
    >(),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const [prior, revise] = useState<Event>(),
    [answers, update] = useState<
      NonNullable<ScheduleData["followUp"]>["answers"]
    >([]);
  const previous = specialistRecord(prior);
  const { approved, heads } = current(events),
    { invalid } = readiness(events);
  const [title, description] = assignments[name];
  const records = [...heads.values()]
    .flat()
    .filter((e) => e.payload.kind === "paper" && e.extensions?.[specialistKey])
    .flatMap((e) => {
      const r = details.safeParse(e.extensions?.[specialistKey]);
      return r.success && r.data.practice === name ? [{ e, d: r.data }] : [];
    });
  return (
    <section>
      <h3>{title}</h3>
      <p>{description}</p>
      <p>
        Use reference, quantity, rate and observed in that order. Positive
        decimal inputs only. The calculated expectation rounds to two places,
        except for the minimum pass count which rounds up.
      </p>
      {prior && (
        <p>
          Revising {prior.id}. Choosing another file starts a retest with fresh
          responses.{" "}
          <button
            onClick={() => {
              revise(undefined);
              set(undefined);
              update([]);
              say("");
            }}
          >
            Cancel revision
          </button>
        </p>
      )}
      <label>
        Specialist listing
        <input
          type="file"
          accept=".csv,.xlsx"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            update([]);
            set(undefined);
            wait(true);
            say("");
            try {
              set({
                ...loadSchedule(name, await sheet(file)),
                hash: await hash(new Uint8Array(await file.arrayBuffer())),
              });
            } catch (e) {
              say(String(e));
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {data && (
        <>
          <Observations
            key={data.hash + (prior?.id ?? "")}
            tests={data.tests}
            answers={answers}
            update={update}
          />
          <button
            onClick={() =>
              download(
                "Reperformance.json",
                new TextEncoder().encode(
                  JSON.stringify(
                    { practice: name, hash: data.hash, tests: data.tests },
                    null,
                    2,
                  ),
                ),
              )
            }
          >
            Download all observations
          </button>
          <form
            key={data.hash + (prior?.id ?? "")}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || disabled) return;
              const f = Object.fromEntries(new FormData(e.currentTarget));
              try {
                if (
                  prior &&
                  (heads.get(prior.target)?.length !== 1 ||
                    heads.get(prior.target)?.[0].id !== prior.id)
                )
                  throw Error(
                    "The workpaper changed. Reopen the latest revision.",
                  );
                const { context, reaffirm, ...fields } = f;
                if (
                  previous &&
                  previous.hash === data.hash &&
                  previous.followUp?.answers.length &&
                  answers.length &&
                  !reaffirm &&
                  (previous.criteria !== String(fields.criteria).trim() ||
                    previous.units !== String(fields.units).trim() ||
                    previous.followUp.context !== String(context).trim())
                )
                  throw Error(
                    "Confirm that you rechecked the responses against the changed criteria, units or scope.",
                  );
                const record = details.parse({
                  followUp: {
                    by: actor,
                    context,
                    previous: prior?.id ?? null,
                    answers,
                  },
                  ...fields,
                  rows: data.raw,
                  practice: name,
                  hash: data.hash,
                });
                const p = paper(
                  name + " · " + title,
                  description +
                    "\nCriteria · " +
                    record.criteria +
                    "\nUnits · " +
                    record.units +
                    "\nSHA-256 " +
                    record.hash,
                );
                if (prior?.payload.kind === "paper") {
                  p.evidence = prior.payload.evidence;
                  p.adjustment = prior.payload.adjustment;
                  p.corrected = prior.payload.corrected;
                  if (prior.payload.response)
                    p.response = prior.payload.response;
                }
                p.owner = record.owner;
                p.assertion = title;
                p.risk =
                  "Reported results may not agree with the specified criteria.";
                const flags = data.tests.filter((r) => r.flagged);
                p.result = [
                  flags.length +
                    " of " +
                    data.tests.length +
                    " require investigation.",
                  record.response + " · follow up by " + record.due,
                  flags.length -
                    answers.length +
                    " pending · " +
                    answers.filter((v) => v.outcome === "Escalated").length +
                    " escalated",
                  ...flags
                    .slice(0, 12)
                    .map((r) => r.reference + " · " + r.difference),
                ].join("\n");
                wait(true);
                await append(
                  p,
                  prior?.target,
                  prior ? [prior.id] : [],
                  () => {
                    revise(undefined);
                    update([]);
                    set(undefined);
                    say(
                      !record.followUp?.context || answers.length < flags.length
                        ? "Results saved. Complete the scope and all exceptions before submitting."
                        : "Results saved. Complete and review the draft in Workpapers.",
                    );
                  },
                  [],
                  {
                    [binderKey]: prior?.extensions?.[binderKey] ?? name,
                    [specialistKey]: record,
                  },
                );
              } catch (err) {
                say(String(err));
              } finally {
                wait(false);
              }
            }}
          >
            <label>
              {prompts[name]}
              <textarea
                name="context"
                maxLength={500}
                defaultValue={previous?.followUp?.context}
              />
            </label>
            <p>
              Complete the practice-specific assessment and record every flagged
              observation before submitting. Escalations remain visible for
              review.
            </p>
            <label>
              Agreed scope, criteria and source of rate
              <textarea
                required
                name="criteria"
                defaultValue={previous?.criteria}
                maxLength={500}
              />
            </label>
            <label>
              Measurement units
              <input
                required
                name="units"
                defaultValue={previous?.units}
                maxLength={80}
              />
            </label>
            <label>
              Investigation and response
              <textarea
                required
                name="response"
                defaultValue={previous?.response}
                maxLength={500}
              />
            </label>
            <label>
              Follow-up owner
              <input
                required
                name="owner"
                defaultValue={previous?.owner}
                maxLength={160}
              />
            </label>
            <label>
              Follow-up date
              <input
                required
                name="due"
                defaultValue={previous?.due}
                type="date"
              />
            </label>
            {previous?.followUp &&
              previous.followUp.answers.length > 0 &&
              previous.hash === data.hash &&
              answers.length > 0 && (
                <label className="check">
                  <input type="checkbox" name="reaffirm" />I rechecked the
                  responses against the changed criteria, units or scope.
                </label>
              )}
            <button disabled={disabled || busy}>Save specialist results</button>
          </form>
        </>
      )}
      {records.map(({ e, d }) => {
        const p = e.payload;
        if (p.kind !== "paper") return null;
        const approval = events.find(
          (v) =>
            v.payload.kind === "review" &&
            v.payload.revision === e.id &&
            !reviewIssue(v, e) &&
            (!d.followUp || replayMatches(v, e)),
        );
        const ready =
          approved.has(e.id) && p.ready && !invalid.has(e.target) && !!approval;
        const indexed = new Map(
          d.followUp?.answers.map((r) => [r.reference, r]),
        );
        return (
          <div key={e.id}>
            <p>
              {d.owner} · {d.due} · {ready ? "Reviewed" : "Review required"}
            </p>
            <p>
              {d.followUp
                ? d.followUp.answers.length +
                  " responses · " +
                  d.followUp.answers.filter((r) => r.outcome === "Escalated")
                    .length +
                  " escalated"
                : "Legacy schedule without replay"}{" "}
              · {e.id}
            </p>
            <button
              disabled={
                busy || disabled || !!data || heads.get(e.target)?.length !== 1
              }
              onClick={() => {
                revise(e);
                set({
                  raw: d.rows,
                  hash: d.hash,
                  tests: inspectSchedule(name, d.rows),
                });
                const own =
                  d.followUp && identity(d.followUp.by) === identity(actor);
                update(own ? d.followUp!.answers : []);
                say(
                  !own && d.followUp?.answers.length
                    ? "Reassess each exception under your name. Previous responses remain in history."
                    : "Continue above or load a replacement listing for a fresh retest.",
                );
              }}
            >
              Continue or retest schedule
            </button>
            <button
              disabled={!ready}
              onClick={async () => {
                const tests = inspectSchedule(d.practice, d.rows);
                await download(
                  "Specialist findings.docx",
                  await wordDraft((para) => [
                    para("Synthetic exercise · " + d.practice, 28, true),
                    para(title, 24, true),
                    para(description),
                    para(d.criteria),
                    para("Units · " + d.units),
                    para("Source SHA-256 " + d.hash),
                    para("Workpaper revision " + e.id),
                    para(
                      "Review " +
                        approval!.id +
                        " · " +
                        approval!.by +
                        " · " +
                        approval!.at,
                    ),
                    para(
                      d.followUp
                        ? "Source replay recorded. Schedule prepared by " +
                            d.followUp.by +
                            " · " +
                            d.followUp.context
                        : "Legacy schedule without independent source replay",
                    ),
                    ...tests.map((t) =>
                      para(
                        t.reference +
                          " · observed " +
                          t.observed +
                          " · expected " +
                          t.expected +
                          " · difference " +
                          t.difference +
                          (indexed.has(t.reference)
                            ? " · " +
                              [
                                indexed.get(t.reference)!.outcome,
                                indexed.get(t.reference)!.evidence,
                                indexed.get(t.reference)!.reason,
                              ].join(" · ")
                            : t.flagged
                              ? " · follow up"
                              : ""),
                      ),
                    ),
                    para(d.response),
                    para(d.owner + " · " + d.due),
                    para("Exercise only. No assurance is expressed."),
                  ]),
                );
              }}
            >
              Export reviewed observations
            </button>
          </div>
        );
      })}
      <p role="status">{message}</p>
    </section>
  );
}
