import {
  currentReturns,
  needsReassessment,
  affectedNotes,
  type Impact,
} from "./disclosure-impact";
import { useEffect, useState } from "react";
import { current, type Event } from "./core";
import {
  disclosure,
  disclosureKey,
  disclosureText,
  disposition,
  questions,
  decisions,
  profileOptions,
  wordingHash,
  type Framework,
  type Disclosure,
} from "./disclosures";
import type { Preparation } from "./accounts-pack";
import { readiness, type Append } from "./audit";
import { binderKey } from "./accounts";
import { sourcesKey } from "./verification";
import { paper } from "./pilot";

export function DisclosureReview({
  events,
  actor,
  append,
  disabled,
  template,
  draft,
}: {
  events: Event[];
  actor: string;
  append: Append;
  disabled: boolean;
  template: Framework;
  draft: Preparation;
}) {
  const [status, say] = useState("");
  const { heads, approved } = current(events),
    report = readiness(events).reporting.group[0];
  if (report?.payload.kind !== "report") return null;
  const versions = [...heads.values()]
    .flat()
    .filter(
      (e) =>
        e.extensions?.[disclosureKey] !== undefined &&
        disclosure.parse(e.extensions[disclosureKey]).template === template,
    );
  const prior = versions[0],
    data = disclosure.safeParse(prior?.extensions?.[disclosureKey]).data;
  const byId = new Map(events.map((e) => [e.id, e]));
  const impacts = currentReturns(heads, byId, report.id, template);
  const stale = !!data && needsReassessment(data, impacts, byId);
  const conflict =
    versions.length > 1 || (prior && heads.get(prior.target)?.length !== 1);
  return (
    <details className="group">
      <summary>
        Disclosure review ·{" "}
        {conflict
          ? "Conflict"
          : !data
            ? "Not started"
            : data.report !== report.id || !data.assessment || stale
              ? "Reassess"
              : approved.has(prior.id)
                ? "Reviewed revision"
                : "In progress"}
      </summary>
      {conflict ? (
        <p role="alert">
          Resolve competing disclosure revisions in Workpapers.
        </p>
      ) : (
        <Checklist
          key={prior?.id || template}
          {...{ data, draft, disabled, actor, impacts, stale }}
          framework={report.payload.framework}
          save={async (record) => {
            const p = paper(
              template + " · disclosure review",
              "Check the selected basis, disclosures and final report for the period ending " +
                draft.period +
                " against applicable requirements.",
              "ASA 700",
            );
            p.result = disclosureText(record);
            p.owner = actor;
            p.assertion = "Presentation";
            p.risk = "Required disclosures may be missing or misleading.";
            say("");
            await append(
              p,
              prior?.target,
              prior ? [prior.id] : [],
              () => say("Disclosure draft saved in Workpapers."),
              [],
              {
                [binderKey]: "Reporting",
                [disclosureKey]: record,
                [sourcesKey]: draft.source,
              },
            );
          }}
        />
      )}
      <p role="status">{status}</p>
    </details>
  );
}

function ReturnImpact({
  impact,
  draft,
  items,
  previous,
}: {
  impact: Impact;
  draft: Preparation;
  items: Disclosure["items"];
  previous?: NonNullable<
    NonNullable<Disclosure["assessment"]>["evidence"]
  >["returns"][number];
}) {
  const { entry, record: r, approval, blocked } = impact;
  const changes = [...r.findings, ...r.cleared];
  const notes = new Set(changes.flatMap((f) => affectedNotes(f, draft.notes)));
  const linked = items.filter(
    (item) => item.note && notes.has(item.note.number),
  );
  return (
    <section
      className="statementNote returnImpact"
      aria-label={"Disclosure impact of " + r.file}
    >
      <h3>
        {r.word ? "Word" : "Excel"} · {r.file}
      </h3>
      <p>
        {r.findings.length} differences · {r.cleared.length} no longer seen ·
        Checked by {r.checkedBy}
      </p>
      <small>Revision {entry.id}</small>
      {r.restart && (
        <p role="alert">
          The comparison baseline changed. Check the earlier findings
          separately.
        </p>
      )}
      {changes.length > 0 && (
        <details>
          <summary>Inspect returned changes ({changes.length})</summary>
          <ol>
            {changes.map((f, i) => (
              <li key={i}>
                <strong>
                  {i >= r.findings.length ? "No longer seen · " : ""}
                  {f.cell} · {f.label}
                </strong>
                <p>Expected · {f.expected || "(blank)"}</p>
                <p>Returned · {f.observed || "(blank)"}</p>
                <p>{f.explanation || "Unresolved"}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
      {linked.length > 0 && (
        <p>
          Check these links in the active draft ·{" "}
          {linked
            .map((v) => "Note " + v.note!.number + " · " + v.topic)
            .join(", ")}
        </p>
      )}
      {blocked || !approval ? (
        <p role="alert">
          {blocked} Save partial work now and return after review.
        </p>
      ) : (
        <>
          <p>
            Reviewed by {approval.by}. Check the original files, any omitted
            disclosures and the effect on other topics.
          </p>
          <label>
            Primary topic for {r.file}
            <select
              name={"impact-" + entry.id}
              defaultValue={previous?.topic ?? ""}
            >
              <option value="">Choose after inspection</option>
              {items.map((item, i) => (
                <option key={item.topic} value={i + 1}>
                  {i + 1}. {item.topic}
                </option>
              ))}
            </select>
          </label>
          <label>
            Disclosure conclusion for {r.file}
            <textarea
              name={"effect-" + entry.id}
              maxLength={1000}
              rows={3}
              defaultValue={previous?.conclusion}
              placeholder="Explain the effect, any further work or why no change is needed."
            />
          </label>
        </>
      )}
    </section>
  );
}

function Checklist({
  data,
  draft,
  disabled,
  actor,
  framework,
  impacts,
  stale,
  save,
}: {
  data?: Disclosure;
  draft: Preparation;
  disabled: boolean;
  actor: string;
  framework: string;
  impacts: Impact[];
  stale: boolean;
  save: (v: Disclosure) => Promise<void>;
}) {
  const { template } = draft,
    topics = questions(template);
  const previous = data?.report === draft.report ? data : undefined,
    a = previous?.assessment;
  const [onlyOpen, filter] = useState<Set<string>>(),
    [message, warn] = useState(""),
    [busy, lock] = useState(false);
  const [digest, setDigest] = useState("");
  const [items, set] = useState<Disclosure["items"]>(() =>
    topics.map(({ topic, required }, i) => {
      const old = previous?.items[i];
      if (old && !(required && old.status === "Not applicable")) return old;
      return { topic, status: "Outstanding", reference: "" };
    }),
  );
  const outstanding = items.filter(
    (v) => v.status === "Outstanding" || !v.reference.trim(),
  ).length;
  const changed = data && (!a || a.wording !== digest);
  useEffect(() => {
    let live = true;
    if (a)
      void wordingHash(draft).then((d) => {
        if (live) setDigest(d);
      });
    return () => {
      live = false;
    };
  }, [a?.wording, draft]);
  function patch(i: number, change: Partial<Disclosure["items"][number]>) {
    const next = { ...items[i], ...change };
    if (!next.note) delete next.note;
    set(items.map((v, j) => (j === i ? next : v)));
    warn("");
  }
  return (
    <form
      className="accountsEditor disclosureReview"
      onSubmit={async (e) => {
        e.preventDefault();
        if (disabled || busy) return;
        const form = new FormData(e.currentTarget);
        warn("");
        lock(true);
        try {
          const digest = await wordingHash(draft);
          if (data && a?.wording !== digest && !form.has("reassessed"))
            throw Error("Confirm reassessment of the changed draft first.");
          const missing = items.find(
            (v) => v.status !== "Outstanding" && !v.reference.trim(),
          );
          if (missing) {
            filter(undefined);
            throw Error(
              "Enter a reference or exclusion reason for " +
                missing.topic +
                ".",
            );
          }
          if (draft.policies.some((p) => !p.trim()))
            throw Error(
              "Complete all three policy prompts before recording the wording for review.",
            );
          if (
            form.get("profile") === "Other or unresolved" &&
            form.get("decision") === "Applicable"
          )
            throw Error(
              "Choose a documented profile before marking the template applicable.",
            );
          const responses = impacts.flatMap(({ entry, approval, blocked }) => {
            if (blocked || !approval) return [];
            const topic = Number(form.get("impact-" + entry.id));
            const conclusion = String(
              form.get("effect-" + entry.id) ?? "",
            ).trim();
            if (!topic && !conclusion) return [];
            if (!topic || !conclusion)
              throw Error(
                "Choose a primary topic and record a conclusion for each response you start.",
              );
            return [
              { revision: entry.id, review: approval.id, topic, conclusion },
            ];
          });
          const parsed = disclosure.safeParse({
            report: draft.report,
            template,
            preparer: actor,
            items,
            assessment: {
              evidence: { accountsBy: draft.preparer, returns: responses },
              edition: "AU-1",
              start: form.get("start"),
              end: draft.period,
              decision: form.get("decision"),
              profile: form.get("profile"),
              authority: form.get("authority"),
              rationale: form.get("rationale"),
              wording: digest,
            },
          });
          if (!parsed.success)
            throw Error(
              "Check period dates, profile, authority and rationale.",
            );
          await save(parsed.data);
        } catch (err) {
          warn(
            err instanceof Error
              ? err.message
              : "Check the disclosure entries.",
          );
        } finally {
          lock(false);
        }
      }}
    >
      <section className="statementNote">
        <h3>AU-1 · {template}</h3>
        <p>
          {framework} · Period ending {draft.period}
        </p>
        <p>
          Confirm the applicable edition and obligations for this period. These
          prompts are illustrative. Assess all additional requirements
          independently. Save the preparation JSON separately to retain the
          exact wording.
        </p>
        {changed && (
          <p role="alert">
            {!data?.assessment
              ? "Earlier 15-topic review. Check each answer and assess the additional topics."
              : !previous
                ? "Reporting revision changed. Reassess the checklist from the new report."
                : "The active wording or note links differ from the saved review. Resume the original preparation or reassess this draft."}
          </p>
        )}
        <div className="disclosureColumns">
          <label>
            Period start
            <input
              name="start"
              type="date"
              required
              max={draft.period}
              defaultValue={a?.start}
            />
          </label>
          <label>
            {template === "Association"
              ? "Jurisdiction"
              : template === "Charity"
                ? "ACNC profile"
                : "Tier 2 basis"}
            <select name="profile" required defaultValue={a?.profile ?? ""}>
              <option value="">Choose the assessment basis</option>
              {profileOptions[template].map((p) => (
                <option key={p}>{p}</option>
              ))}
              <option>Other or unresolved</option>
            </select>
          </label>
        </div>
        <label>
          Applicable compilation, legislation or regulator guidance
          <input
            name="authority"
            maxLength={300}
            required
            defaultValue={a?.authority}
          />
        </label>
        <label>
          Template assessment
          <select name="decision" defaultValue={a?.decision ?? "Unresolved"}>
            {decisions.options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Reason for the assessment
          <textarea
            name="rationale"
            required
            maxLength={500}
            defaultValue={a?.rationale}
          />
        </label>
        <p>
          Resolve outstanding topics before submitting an applicable checklist.
          For an excluded template, document and review the exclusion
          separately. Only an applicable, independently reviewed checklist can
          accompany a draft. Saving a revision requires fresh approval.
        </p>
      </section>
      {impacts.length > 0 && (
        <>
          <h3>Returned draft reassessment</h3>
          <p>
            Account for every saved return for this template and reporting
            revision before submission. A retest requires a fresh conclusion
            even when no changes remain.
          </p>
          {stale && (
            <p role="alert">
              Reassess returned drafts before submitting the checklist or
              exporting reviewed accounts.
            </p>
          )}
          {impacts.map((impact) => (
            <ReturnImpact
              key={impact.entry.id + "-" + (changed ? "new" : "saved")}
              impact={impact}
              draft={draft}
              items={items}
              previous={
                !changed
                  ? a?.evidence?.returns.find(
                      (x) => x.revision === impact.entry.id,
                    )
                  : undefined
              }
            />
          ))}
        </>
      )}
      <div className="statementTitle">
        <strong aria-live="polite">
          {outstanding} of {items.length} outstanding
        </strong>
        <label className="check">
          <input
            type="checkbox"
            checked={!!onlyOpen}
            onChange={(e) =>
              filter(
                e.target.checked
                  ? new Set(
                      items
                        .filter(
                          (v) =>
                            v.status === "Outstanding" || !v.reference.trim(),
                        )
                        .map((v) => v.topic),
                    )
                  : undefined,
              )
            }
          />
          Show outstanding only (at selection)
        </label>
      </div>
      <div
        className="disclosureList"
        role="region"
        aria-label="Disclosure topics"
        tabIndex={0}
      >
        {items.map((v, i) => {
          const q = topics[i];
          if (onlyOpen && !onlyOpen.has(v.topic)) return null;
          return (
            <fieldset key={v.topic}>
              <legend>
                {i + 1}. {v.topic}
              </legend>
              <p>{q.hint}</p>
              <div className="disclosureColumns">
                <label>
                  Applicability
                  <select
                    name={"scope" + i}
                    value={v.status}
                    onChange={(e) =>
                      patch(i, {
                        status: disposition.parse(e.target.value),
                        note: undefined,
                        reference: "",
                      })
                    }
                  >
                    {disposition.options
                      .filter((s) => !q.required || s !== "Not applicable")
                      .map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                  </select>
                </label>
                {v.status === "Included" && (
                  <label>
                    Statement note
                    <select
                      name={"link" + i}
                      value={v.note?.number ?? ""}
                      onChange={(e) => {
                        const number = Number(e.target.value);
                        patch(i, {
                          note: number
                            ? {
                                number,
                                caption: draft.notes[number - 1].caption,
                              }
                            : undefined,
                        });
                      }}
                    >
                      <option value="">Use the written reference</option>
                      {draft.notes.map((n, j) => (
                        <option value={j + 1} key={n.caption}>
                          {j + 1} · {n.caption}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <label>
                {v.status === "Included"
                  ? "Disclosure reference"
                  : v.status === "Not applicable"
                    ? "Reason for exclusion"
                    : "Follow-up (optional)"}
                <input
                  name={"note" + i}
                  maxLength={400}
                  value={v.reference}
                  onChange={(e) => patch(i, { reference: e.target.value })}
                />
              </label>
            </fieldset>
          );
        })}
        {onlyOpen?.size === 0 && (
          <p>All topics assessed. Clear the filter to inspect your answers.</p>
        )}
      </div>
      {changed && (
        <label className="check" key={digest}>
          <input type="checkbox" name="reassessed" required />I have reassessed
          the entries against the active draft.
        </label>
      )}
      <button disabled={disabled || busy}>Save disclosure draft</button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
