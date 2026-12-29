import { useState } from "react";
import { current, type Event } from "./core";
import {
  disclosure,
  disclosureKey,
  disclosureText,
  disposition,
  prompts,
  type Framework,
} from "./disclosures";
import type { Append } from "./audit";
import { readiness } from "./audit";
import { binderKey } from "./accounts";
import { sourcesKey } from "./verification";
import { paper } from "./pilot";

export function DisclosureReview({
  events,
  actor,
  append,
  disabled,
  template,
}: {
  events: Event[];
  actor: string;
  append: Append;
  disabled: boolean;
  template: Framework;
}) {
  const [status, say] = useState("");
  const { heads, approved } = current(events),
    report = readiness(events).reporting.group[0];
  if (report?.payload.kind !== "report") return null;
  const source = report.payload;
  const versions = [...heads.values()]
    .flat()
    .filter(
      (e) =>
        disclosure.safeParse(e.extensions?.[disclosureKey]).data?.template ===
        template,
    );
  const prior = versions[0],
    data = disclosure.safeParse(prior?.extensions?.[disclosureKey]).data;
  const conflict = versions.length > 1;
  return (
    <details className="group">
      <summary>
        Disclosure review ·{" "}
        {conflict
          ? "Conflict"
          : !data
            ? "Not started"
            : data.report !== report.id
              ? "Reassess"
              : approved.has(prior.id)
                ? "Reviewed"
                : "In progress"}
      </summary>
      <p>
        Record the note reference or explain exclusion for each prompt. Consider
        additional requirements for the period. Resolve outstanding items before
        submitting in Workpapers.
      </p>
      {conflict ? (
        <p role="alert">
          Resolve competing disclosure revisions in Workpapers.
        </p>
      ) : (
        <form
          key={prior?.id || template}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              const record = disclosure.parse({
                report: report.id,
                preparer: actor,
                template,
                items: prompts(template).map((topic, i) => ({
                  topic,
                  status: f.get("scope" + i),
                  reference: f.get("note" + i),
                })),
              });
              const p = paper(
                template + " · disclosure review",
                "Check the basis, the disclosures and the complete financial report for the period ending " +
                  source.periodEnd +
                  " against applicable requirements.",
                "ASA 700",
              );
              p.result = disclosureText(record);
              p.owner = actor;
              p.assertion = "Presentation";
              p.risk = "Required disclosures may be missing or misleading.";
              append(
                p,
                prior?.target,
                prior ? [prior.id] : [],
                () => say("Disclosure draft saved in Workpapers."),
                [],
                {
                  [binderKey]: "Reporting",
                  [disclosureKey]: record,
                  [sourcesKey]: [
                    source.balance,
                    source.lead,
                    ...(source.register ? [source.register] : []),
                  ],
                },
              );
            } catch {
              say(
                "Check all entries, including eligibility and basis of preparation.",
              );
            }
          }}
        >
          {prompts(template).map((topic, i) => (
            <fieldset key={topic}>
              <legend>{topic}</legend>
              <label>
                Applicability
                <select
                  name={"scope" + i}
                  defaultValue={
                    data?.items[i].status ||
                    (i === 0 ? "Included" : "Outstanding")
                  }
                >
                  {disposition.options
                    .filter((o) => i || o === "Included")
                    .map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                </select>
              </label>
              <label>
                Note or explanation
                <input
                  required
                  maxLength={400}
                  name={"note" + i}
                  defaultValue={data?.items[i].reference}
                />
              </label>
            </fieldset>
          ))}
          <button disabled={disabled}>Save disclosure draft</button>
        </form>
      )}
      <p role="status">{status}</p>
    </details>
  );
}
