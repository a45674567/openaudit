import { specialistRecord, specialistOpen } from "./specialist-review";
import { SpecialistApproval, SpecialistDetails } from "./specialist-ui";
import { disclosureAuthor } from "./disclosure-impact";
import { comparativeKey, comparativeRecord } from "./comparative-review";
import { CheckDetails, ComparativeApproval } from "./comparative-review-ui";
import { wordEvent, returnRecord } from "./returned";
import { digitalKey, digitalRecord } from "./digital-review";
import { canUse, prepared, programmeKey } from "./programme";
import { SavedDesign } from "./designer-ui";
import { resolutionKey } from "./workbench-links";
import { Reservation } from "./collaboration";
import type { Connection } from "./store";
import { permanent } from "./rollover";
import { folder, binderKey } from "./accounts";
import { standards } from "./standards";
import { identity } from "./quality";
import { isFrozen } from "./core";
import type { PaperStart, ResponseLink } from "./risk";
import { project, populationRows } from "./sampling";
import { compare } from "./balance";
import { useState } from "react";
import {
  amount,
  current,
  decimal,
  money,
  uuid,
  type Event,
  type Row,
} from "./core";
import { levels, readiness, type Append, type Item } from "./audit";
import { Plus, ChevronLeft, ShieldCheck } from "lucide-react";
export type Props = {
  events: Event[];
  append: Append;
  pick: (row: Row) => void;
  actor: string;
  teamRole?: string;
  teamConnection?: Connection | null;
};
const templates = [
  [
    "ASA 240",
    "Journal entries",
    "Occurrence",
    "Examine unusual postings and corroborate the rationale for selected journals.",
  ],
  [
    "ASA 315 / 330",
    "Risk response",
    "Completeness",
    "Document the risk and perform the planned response.",
  ],
  [
    "ASA 450",
    "Misstatements",
    "Accuracy",
    "Quantify the difference and assess management’s correction.",
  ],
  [
    "ASA 500",
    "Invoice testing",
    "Occurrence",
    "Agree selected ledger items to source documents.",
  ],
  [
    "ASA 505",
    "External confirmation",
    "Existence",
    "Document control of the request, responses and alternative work.",
  ],
  [
    "ASA 520",
    "Analytical procedures",
    "Accuracy",
    "Compare actual results to an independent expectation and investigate differences.",
  ],
  [
    "ASA 530",
    "Sampling",
    "Completeness",
    "Reconcile the population and document sample design, exceptions and evaluation.",
  ],
  [
    "ASA 540",
    "Estimates",
    "Valuation",
    "Evaluate management’s assumptions, data and estimation method.",
  ],
  [
    "ASA 560",
    "Subsequent events",
    "Completeness",
    "Inspect minutes and interim results, make enquiries and assess later facts.",
  ],
  [
    "ASA 570",
    "Going concern",
    "Presentation",
    "Evaluate forecasts, financing and relevant disclosures.",
  ],
  [
    "ASA 700",
    "Reporting",
    "Presentation",
    "Document the basis for the proposed report and unresolved matters.",
  ],
  [
    "ASA 550",
    "Related parties",
    "Completeness",
    "Inspect declarations, minutes and confirmations. Trace related transactions to agreements, approval, accounting and disclosures.",
  ],
  [
    "ASA 580",
    "Written representations",
    "Completeness",
    "Evaluate management authority, coverage, timing and reliability. Corroborate each representation and investigate exceptions.",
  ],
  [
    "ASA 250",
    "Laws and regulations",
    "Completeness",
    "Assess the framework, test direct effects, inspect regulator correspondence and enquire about compliance. Investigate exceptions and evaluate reporting duties.",
  ],
  [
    "ASA 502",
    "Litigation and claims",
    "Completeness",
    "Inspect minutes, legal correspondence and expenses. Enquire about claims and new referrals. Evaluate counsel responses, provisions and disclosure.",
  ],
  [
    "ASA 260 / 265",
    "Governance communications",
    "Completeness",
    "Evaluate recipients, timely two-way communication and significant findings. Assess control deficiencies individually and in combination. Check delivery and retained records.",
  ],
  [
    "ASA 701",
    "Key audit matters",
    "Presentation",
    "Trace matters from governance communications to the final selection. Check significance, omissions, cross-references and the descriptions in the report.",
  ],
  [
    "ASA 720",
    "Other information",
    "Presentation",
    "Identify the annual report documents and retain final versions. Compare selected amounts and narrative with the financial report and audit knowledge. Investigate inconsistencies and evaluate reporting implications.",
  ],
  [
    "ASA 402",
    "Service organisations",
    "Completeness",
    "Assess outsourced services and the affected assertions. Evaluate user controls and assurance reports, test operating effectiveness where relevant and document remaining evidence gaps.",
  ],
];
export function Sign({
  e,
  actor,
  events,
  append,
}: { e: Event } & Omit<Props, "pick">) {
  const specialist = specialistRecord(e);
  const comparative = comparativeRecord(e);
  const reviews = events.filter(
    (x) => x.payload.kind === "review" && x.payload.revision === e.id,
  );
  return (
    <section className="group">
      <strong>
        Prepared by {e.by} · {new Date(e.at).toLocaleString()}
      </strong>
      {reviews.length ? (
        reviews.map((x) => (
          <p key={x.id}>
            Reviewed by {x.by} · {new Date(x.at).toLocaleString()}
            <br />
            {x.payload.kind === "review" && x.payload.text}
          </p>
        ))
      ) : isFrozen(events) ? null : !identity(actor) ||
        identity(e.by) === identity(actor) ||
        disclosureAuthor(e, actor) ||
        (specialist?.followUp &&
          identity(specialist.followUp.by) === identity(actor)) ||
        (comparative && identity(comparative.checkedBy) === identity(actor)) ||
        (wordEvent(e) &&
          identity(returnRecord(e)!.checkedBy) === identity(actor)) ||
        (e.extensions?.[digitalKey] !== undefined &&
          identity(digitalRecord(e)!.checkedBy) === identity(actor)) ||
        (e.extensions?.[programmeKey] !== undefined &&
          prepared(events, e, actor)) ? (
        <p>Another auditor must review this revision.</p>
      ) : specialist?.followUp ? (
        <SpecialistApproval key={e.id + actor} entry={e} append={append} />
      ) : comparative ? (
        <ComparativeApproval key={e.id + actor} {...{ events, e, append }} />
      ) : (
        <form
          onSubmit={(f) => {
            f.preventDefault();
            const scope = String(
              new FormData(f.currentTarget).get("scope"),
            ).trim();
            if (!scope) return;
            append(
              {
                kind: "review",
                revision: e.id,
                text: scope,
              },
              e.target,
            );
          }}
        >
          <label>
            Extent and outcome of review
            <textarea name="scope" required />
          </label>
          <button className="primary">
            <ShieldCheck />
            Approve revision
          </button>
        </form>
      )}
    </section>
  );
}
function workpaperMetadata(
  e: Event | undefined,
  group: Event[],
  label: string,
  reason: string,
) {
  if (!label && !e?.extensions && group.length < 2) return undefined;
  const result: NonNullable<Event["extensions"]> = {
    ...e?.extensions,
    [binderKey]: label,
  };
  delete result[resolutionKey];
  if (group.length > 1 && e) result[resolutionKey] = { start: e.id, reason };
  return result;
}
export function Papers(props: Props & { start?: PaperStart }) {
  const [targets, setTargets] = useState<Record<number, string>>({
    1: props.start?.target ?? "",
  });
  function claim(tab: number, target: string) {
    const existing =
      target && tabs.find((id) => id !== tab && targets[id] === target);
    if (existing) {
      select(existing);
      return false;
    }
    setTargets((t) => ({ ...t, [tab]: target }));
    return true;
  }
  const [tabs, update] = useState<number[]>([1]),
    [active, select] = useState(1);
  return (
    <>
      <div className="paperTabs" aria-label="Workpaper tabs">
        {tabs.map((id) => (
          <button
            key={id}
            aria-pressed={active === id}
            onClick={() => select(id)}
          >
            Tab {id}
          </button>
        ))}
        <button
          disabled={tabs.length >= 5}
          onClick={() => {
            const id = Math.max(...tabs) + 1;
            update([...tabs, id]);
            select(id);
          }}
        >
          New tab
        </button>
        {tabs.length > 1 && (
          <button
            onClick={() => {
              if (!confirm("Close this tab and discard any unsaved input?"))
                return;
              const left = tabs.filter((id) => id !== active);
              update(left);
              select(left[0]);
              setTargets((t) => ({ ...t, [active]: "" }));
            }}
          >
            Close tab
          </button>
        )}
      </div>
      {tabs.length > 1 && (
        <small>
          Save changes before leaving Workpapers. Tabs stay open only in this
          view.
        </small>
      )}
      {tabs.map((id) => (
        <div key={id} className="paperTab" hidden={active !== id}>
          <PaperEditor
            {...props}
            claim={(target) => claim(id, target)}
            start={id === 1 ? props.start : undefined}
          />
        </div>
      ))}
    </>
  );
}
function PaperEditor(
  props: Props & { start?: PaperStart; claim: (id: string) => boolean },
) {
  const { events, actor, append, pick } = props,
    { rows, state } = current(events),
    { papers, reviewed, invalid, exposure, net, risks, misstatements } =
      readiness(events);
  const initial = papers.find((g) => g[0].target === props.start?.target)?.[0]
    .payload;
  const existing = initial?.kind === "paper" ? initial : undefined;
  const [response, bind] = useState<ResponseLink | undefined>(
    existing?.response ?? props.start?.response,
  );
  const choices = risks
    .filter(canUse)
    .flatMap((r) => r.steps.map((step) => ({ ...step, risk: r.risk })));
  const selected = choices.find(
    (v) =>
      v.response.revision === response?.revision &&
      v.response.step === response?.step,
  );
  const stale = !!response && !selected;
  const [target, set] = useState(props.start?.target ?? ""),
    [index, choose] = useState(0),
    [query, search] = useState("");
  const group = papers.find((g) => g[0].target === target) || [],
    e = group[index] || group[0],
    specialist = specialistRecord(e),
    p = e?.payload.kind === "paper" ? e.payload : undefined;
  const [tpl, change] = useState(3),
    [links, link] = useState<string[]>(
      existing?.evidence.map((l) => l.row) ?? [],
    );
  function edit(id: string, data?: Item<"paper">, i = 0) {
    if (!props.claim(id)) return;
    set(id);
    bind(data?.response);
    choose(i);
    link(data?.evidence.map((l) => l.row) || []);
    search("");
  }
  const managerOnly =
    !!props.teamRole &&
    props.teamRole !== "manager" &&
    events.some((v) => v.target === target && permanent(v));
  const eligible = rows.filter((r) => state(r.id).decision);
  const linked = eligible.filter((r) => links.includes(r.id));
  if (!target)
    return (
      <>
        <div className="heading">
          <h2>Workpapers</h2>
          <button
            disabled={isFrozen(events)}
            className="primary"
            onClick={() => edit(uuid())}
          >
            <Plus />
            New workpaper
          </button>
        </div>
        <p>
          {reviewed} of {papers.length} reviewed · Uncorrected differences{" "}
          {money(net)} net / {money(exposure)} absolute
          {misstatements.register.length > 0 &&
            (misstatements.status === "Reviewed"
              ? " · Reviewed register"
              : " · Workpapers only, register pending")}
        </p>
        <div className="group">
          {papers.map((g) => {
            const e = g[0],
              p = e.payload;
            if (p.kind !== "paper") return null;
            return (
              <button
                className="doc"
                key={e.target}
                onClick={() => edit(e.target, p)}
              >
                <span>
                  {p.title}
                  <small>
                    {p.standard} · {p.owner || "Unassigned"} · {p.assessment}{" "}
                    risk
                  </small>
                </span>
                <span className="grow" />
                {g.length > 1
                  ? "Conflict"
                  : invalid.has(e.target)
                    ? p.response
                      ? "Reassess links"
                      : "Evidence changed"
                    : state(e.target).status === "Reviewed"
                      ? "Reviewed"
                      : p.ready
                        ? "Awaiting review"
                        : "Draft"}
              </button>
            );
          })}
          {!papers.length && (
            <p>
              Start from a procedure template, identify the risk and link your
              testing results.
            </p>
          )}
        </div>
      </>
    );
  return (
    <>
      <button
        onClick={() => {
          props.claim("");
          set("");
        }}
      >
        <ChevronLeft />
        Workpapers
      </button>
      <h2>{p?.title || "New workpaper"}</h2>
      {e && <SavedDesign events={events} entry={e} />}
      {p &&
        e &&
        props.teamConnection?.reservations &&
        props.teamRole !== "reviewer" &&
        !managerOnly &&
        !isFrozen(events) && (
          <Reservation
            key={target}
            entry={e}
            connection={props.teamConnection}
          />
        )}
      {events
        .filter(
          (v) =>
            v.target === target &&
            v.payload.kind === "paper" &&
            v.parents.length > 1 &&
            v.extensions?.[resolutionKey],
        )
        .map((v) => {
          const record = v.extensions![resolutionKey];
          return (
            record &&
            typeof record === "object" &&
            !Array.isArray(record) &&
            typeof record.reason === "string" && (
              <details key={v.id}>
                <summary>
                  Reconciliation · {v.by} · {v.at.slice(0, 10)}
                </summary>
                <p>{record.reason}</p>
                <p>
                  Starting version ·{" "}
                  {typeof record.start === "string" ? record.start : "Unknown"}
                </p>
                <p>Revisions · {v.parents.join(", ")}</p>
              </details>
            )
          );
        })}
      {group.length > 1 && (
        <div className="conflict">
          Concurrent workpapers. Choose a starting revision, reconcile the
          differences and save.
          {group.map((v, i) => (
            <details key={v.id}>
              <summary>
                {v.by} · {v.at}
              </summary>
              <pre>{JSON.stringify(v.payload, null, 2)}</pre>
              <button
                onClick={() =>
                  v.payload.kind === "paper" && edit(target, v.payload, i)
                }
              >
                Use this version
              </button>
            </details>
          ))}
        </div>
      )}
      {specialist?.followUp && (
        <SpecialistDetails key={e!.id} data={specialist} />
      )}
      {e?.extensions?.[comparativeKey] !== undefined && (
        <CheckDetails record={comparativeRecord(e)!} />
      )}
      {invalid.has(target) && (
        <p role="alert">
          {specialist?.followUp && specialistOpen(specialist)
            ? "Complete the specialist scope and each flagged observation in Planning."
            : e?.extensions?.[comparativeKey] !== undefined
              ? "Repeat the comparison in Reporting against the reviewed sources."
              : e && wordEvent(e)
                ? "Resolve differences or refresh the report in Reporting → Check returned accounts."
                : e?.extensions?.[digitalKey] !== undefined
                  ? "Resolve differences or refresh the reviewed statement sources in Reporting → Check returned XBRL."
                  : "Review changed evidence and programme links. Saving updates references to current decisions."}
        </p>
      )}
      {!p && !response && (
        <label>
          Procedure template
          <select value={tpl} onChange={(v) => change(Number(v.target.value))}>
            {templates.map(([code, name], i) => (
              <option value={i} key={code}>
                {code} · {name}
              </option>
            ))}
          </select>
        </label>
      )}
      <form
        className="group"
        key={(e?.id || target) + tpl}
        onSubmit={(f) => {
          f.preventDefault();
          const form = new FormData(f.currentTarget),
            read = (k: string) => String(form.get(k) || "").trim();
          const ready =
            (f.nativeEvent as SubmitEvent).submitter?.id === "submit";
          let adjustment = 0;
          try {
            adjustment = amount(read("adjustment") || "0");
          } catch {
            return alert(
              "Enter an AUD amount with at most two decimal places.",
            );
          }
          if (stale)
            return alert(
              "Select a current programme procedure or explicitly detach the workpaper.",
            );
          if (group.length > 1 && !read("reconciliation"))
            return alert("Explain how the competing versions were reconciled.");
          const data: Item<"paper"> = {
            kind: "paper",
            response,
            title: read("title"),
            owner: read("owner"),
            standard: read("standard"),
            risk: selected?.risk.description ?? read("risk"),
            assertion: selected?.step.assertion ?? read("assertion"),
            assessment:
              selected?.risk.assessment ??
              (read("assessment") as Item<"paper">["assessment"]),
            procedure: selected?.step.procedure ?? read("procedure"),
            result: read("result"),
            conclusion: read("conclusion"),
            adjustment,
            corrected: form.has("corrected"),
            ready,
            evidence: linked.map((r) => ({
              row: r.id,
              revision: state(r.id).versions[0].id,
            })),
          };
          if (
            ready &&
            [
              data.risk,
              data.assertion,
              data.procedure,
              data.result,
              data.conclusion,
              data.owner,
            ].some((x) => !x)
          )
            return alert(
              "Complete the owner, risk, assertion, procedure, results and conclusion first.",
            );
          if (
            ready &&
            ((e && wordEvent(e)) ||
              e?.extensions?.[digitalKey] !== undefined ||
              e?.extensions?.[comparativeKey] !== undefined) &&
            invalid.has(target)
          )
            return alert(
              "Resolve the comparison in Reporting before submitting this revision.",
            );
          if (
            ready &&
            e?.extensions?.["org.openaudit.disclosure"] &&
            invalid.has(target)
          )
            return alert(
              "Revisit Reporting and resolve the disclosure checklist against the current report first.",
            );
          if (ready && specialist?.followUp && specialistOpen(specialist))
            return alert(
              "Complete the specialist assessment in Planning first.",
            );
          if (links.length !== linked.length)
            return alert("Resolve the linked evidence conflicts first.");
          append(
            data,
            target,
            group.map((v) => v.id),
            undefined,
            [],
            workpaperMetadata(e, group, read("folder"), read("reconciliation")),
          );
        }}
      >
        <label>
          Title
          <input
            required
            name="title"
            defaultValue={
              p?.title ??
              (selected
                ? selected.risk.area + " · " + selected.step.assertion
                : templates[tpl][1])
            }
          />
        </label>
        <label>
          Binder folder
          <input
            name="folder"
            maxLength={100}
            placeholder="Inventory or Permanent"
            defaultValue={folder(e)}
          />
        </label>
        {managerOnly && (
          <p role="status">
            Only a manager may change this Permanent workpaper. Review and
            comments remain available.
          </p>
        )}
        <label>
          Assigned to
          <input
            name="owner"
            defaultValue={p?.owner ?? selected?.step.owner ?? actor}
          />
        </label>
        <label>
          Methodology reference
          <input
            name="standard"
            defaultValue={
              p?.standard ?? (selected ? "ASA 315 / 330" : templates[tpl][0])
            }
          />
        </label>
        {(choices.length > 0 || response) && (
          <label>
            Audit programme link
            <select
              name="response"
              value={
                selected
                  ? selected.response.revision + selected.response.step
                  : stale
                    ? "stale"
                    : ""
              }
              onChange={(e) =>
                bind(
                  choices.find(
                    (x) =>
                      x.response.revision + x.response.step === e.target.value,
                  )?.response,
                )
              }
            >
              <option value="">Standalone workpaper</option>
              {stale && (
                <option disabled value="stale">
                  Reassessment required
                </option>
              )}
              {choices.map(({ response: ref, risk, step }) => (
                <option
                  key={ref.revision + ref.step}
                  value={ref.revision + ref.step}
                >
                  {risk.area} · {step.assertion} · {step.procedure.slice(0, 80)}
                </option>
              ))}
            </select>
          </label>
        )}
        {stale && (
          <p role="alert">
            The linked assessment changed, was retired or has conflicting
            versions. Select the current procedure or detach this workpaper by
            choosing Standalone workpaper.
          </p>
        )}
        {selected ? (
          <div className="programmeLink">
            <strong>
              {selected.risk.area} · {selected.risk.assessment} risk
            </strong>
            <p>{selected.risk.description}</p>
            <strong>
              {selected.step.assertion} · {selected.step.method}
            </strong>
            <p>{selected.step.procedure}</p>
            <small>
              {selected.step.owner} · {selected.step.timing}
            </small>
          </div>
        ) : (
          <>
            <label>
              Identified risk
              <textarea name="risk" defaultValue={p?.risk} />
            </label>
            <label>
              Risk assessment
              <select
                name="assessment"
                defaultValue={p?.assessment || "Moderate"}
              >
                {["Low", "Moderate", "High", "Significant"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Financial statement assertion
              <input
                name="assertion"
                defaultValue={p?.assertion ?? templates[tpl][2]}
              />
            </label>
            <label>
              Audit procedure
              <textarea
                name="procedure"
                defaultValue={p?.procedure ?? templates[tpl][3]}
              />
            </label>
          </>
        )}
        <h3>Supporting decisions · {linked.length}</h3>
        <input
          placeholder="Find tested transactions"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="choicesList">
          {eligible
            .filter((r) =>
              [r.invoice, r.supplier]
                .join(" ")
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .slice(0, 100)
            .map((r) => (
              <label className="check" key={r.id}>
                <input
                  type="checkbox"
                  checked={links.includes(r.id)}
                  onChange={(f) =>
                    link(
                      f.target.checked
                        ? [...links, r.id]
                        : links.filter((id) => id !== r.id),
                    )
                  }
                />
                {r.supplier} · {r.invoice} · {state(r.id).decision?.status}
              </label>
            ))}
        </div>
        {linked.map((r) => (
          <button type="button" key={r.id} onClick={() => pick(r)}>
            Inspect {r.invoice} · {money(r.cents)}
          </button>
        ))}
        <label>
          Results and exceptions
          <textarea name="result" defaultValue={p?.result} />
        </label>
        <label>
          Signed misstatement (AUD)
          <input name="adjustment" defaultValue={decimal(p?.adjustment || 0)} />
        </label>
        <label className="check">
          <input
            type="checkbox"
            name="corrected"
            defaultChecked={p?.corrected}
          />
          Corrected by management
        </label>
        <label>
          Conclusion
          <textarea name="conclusion" defaultValue={p?.conclusion} />
        </label>
        {group.length > 1 && (
          <label>
            How were the competing versions reconciled?
            <textarea name="reconciliation" required maxLength={1500} />
          </label>
        )}
        <button disabled={isFrozen(events) || stale || managerOnly}>
          Save draft
        </button>
        <button
          disabled={isFrozen(events) || stale || managerOnly}
          id="submit"
          className="primary"
        >
          Submit for review
        </button>
      </form>
      {p?.ready && !invalid.has(target) && <Sign {...props} e={e} />}
    </>
  );
}
export function Materiality(props: Props) {
  const { events, append } = props,
    { thresholds } = readiness(events),
    e = thresholds[0],
    p = e?.payload.kind === "threshold" ? e.payload : undefined;
  const [err, set] = useState("");
  const l = p && levels(p.benchmark, p.rate, p.performance);
  // One target per engagement for this calculation, separate from the legacy plan.
  const id = events[0].eng,
    target = id.slice(0, -1) + (id.endsWith("0") ? "1" : "0");
  return (
    <>
      <h2>Materiality · ASA 320</h2>
      {thresholds.length > 1 && (
        <div className="conflict">
          Reconcile all versions before saving.
          {thresholds.map((v) => (
            <pre key={v.id}>{JSON.stringify(v.payload, null, 2)}</pre>
          ))}
        </div>
      )}
      <form
        className="group"
        key={e?.id || id}
        onSubmit={(f) => {
          f.preventDefault();
          const fields = new FormData(f.currentTarget),
            val = (k: string) => String(fields.get(k)).trim();
          try {
            const benchmark = amount(val("benchmark")),
              rate = amount(val("rate")),
              performance = amount(val("performance"));
            if (
              benchmark <= 0 ||
              Math.min(rate, performance) <= 0 ||
              Math.max(rate, performance) > 10000 ||
              levels(benchmark, rate, performance).performance < 1
            )
              throw Error(
                "Use positive amounts and percentages up to 100. The result must be at least one cent.",
              );
            set("");
            append(
              {
                kind: "threshold",
                basis: val("basis"),
                benchmark,
                rate,
                performance,
                rationale: val("why"),
              },
              e?.target || target,
              thresholds.map((v) => v.id),
            );
          } catch (e) {
            set(String(e));
          }
        }}
      >
        <label>
          Benchmark name
          <input required name="basis" defaultValue={p?.basis} />
        </label>
        <label>
          Benchmark (AUD)
          <input
            required
            name="benchmark"
            defaultValue={p && decimal(p.benchmark)}
          />
        </label>
        <label>
          Overall materiality (%)
          <input name="rate" required defaultValue={p && decimal(p.rate)} />
        </label>
        <label>
          Performance materiality (% of overall)
          <input
            name="performance"
            required
            defaultValue={p && decimal(p.performance)}
          />
        </label>
        <label>
          Basis for judgement
          <textarea name="why" required defaultValue={p?.rationale} />
        </label>
        {err && <p role="alert">{err}</p>}
        <button disabled={isFrozen(events)} className="primary">
          Calculate and save
        </button>
      </form>
      {l && thresholds.length === 1 && (
        <>
          <p>
            Overall {money(l.overall)} · Performance {money(l.performance)}
          </p>
          <Sign {...props} e={e} />
        </>
      )}
    </>
  );
}
export function Completion({ events, append }: Props) {
  const audit = readiness(events);
  const report = standards(events, audit);
  const {
    quality,
    issues,
    signed,
    checkpoints,
    basis,
    net,
    exposure,
    balances,
    leads,
    misstatements,
    estimates,
    services,
    procedures,
    governance,
    claims,
    laws,
    representations,
    related,
    groupAudit,
    reporting,
    closing,
    requests,
    evaluations,
    risks,
    samplingScope,
  } = audit;
  return (
    <>
      <h2>Completion review</h2>
      <details className="group standards">
        <summary>
          Australian standards checks · {report.attention}{" "}
          {report.attention === 1 ? "needs" : "need"} attention ·{" "}
          {report.manual} manual
        </summary>
        <p>
          These checks look for documentation and consistent references. Confirm
          the applicable standards, actual work dates and sufficiency of
          evidence separately. A recorded item does not establish compliance.
        </p>
        {report.checks.map((c) => (
          <section key={c.code}>
            <strong>
              {c.reference} · {c.result}
            </strong>
            <p>{c.detail}</p>
            {c.revisions.length > 0 && (
              <small>
                Revisions ·{" "}
                {c.revisions
                  .slice(0, 8)
                  .map((id) => id.slice(0, 8))
                  .join(", ")}
                {c.revisions.length > 8 ? " …" : ""}
              </small>
            )}
          </section>
        ))}
      </details>
      <p>
        Engagement quality · {quality.status}
        {!quality.history.length &&
          " · Assess whether an independent review is required in Quality."}
      </p>
      <p>
        Uncorrected differences · {money(net)} net · {money(exposure)} absolute
      </p>
      {services.versions.length > 0 && (
        <p>Service organisations · ASA 402 · {services.status}</p>
      )}
      {procedures.versions.length > 0 && (
        <p>Analytical procedures · ASA 520 · {procedures.status}</p>
      )}
      {governance.versions.length > 0 && (
        <p>Governance · ASA 260 / 265 · {governance.status}</p>
      )}
      {claims.versions.length > 0 && (
        <p>Litigation and claims · ASA 502 · {claims.status}</p>
      )}
      {laws.versions.length > 0 && (
        <p>Laws and regulations · ASA 250 · {laws.status}</p>
      )}
      {representations.versions.length > 0 && (
        <p>Written representations · ASA 580 · {representations.status}</p>
      )}
      {related.versions.length > 0 && (
        <p>Related parties · ASA 550 · {related.status}</p>
      )}
      {groupAudit.versions.length > 0 && (
        <p>Group audit · ASA 600 · {groupAudit.status}</p>
      )}
      {!!estimates.cases.length && (
        <section className="group">
          <h3>Accounting estimates · ASA 540</h3>
          {estimates.cases.map((c) => (
            <p key={c.target}>
              {c.versions[0].p.title} · {c.status}
              {c.status !== "Conflict" &&
                c.status !== "Retired" &&
                " · " + c.versions[0].p.conclusion}
            </p>
          ))}
        </section>
      )}
      {!!reporting.group.length && (
        <section className="group">
          <h3>Reporting · {reporting.status}</h3>
          {reporting.group.map(
            (e) =>
              e.payload.kind === "report" && (
                <p key={e.id}>
                  Draft opinion · {e.payload.opinion} ·{" "}
                  {
                    e.payload.checks.filter((c) => c.finding === "Deficiency")
                      .length
                  }{" "}
                  disclosure deficiencies
                </p>
              ),
          )}
        </section>
      )}
      {!!closing.group.length && (
        <section className="group">
          <h3>Finalisation · {closing.status}</h3>
          {closing.group.map(
            (e) =>
              e.payload.kind === "closing" && (
                <div key={e.id}>
                  <p>Going concern · {e.payload.conclusion}</p>
                  <p>
                    Subsequent events · {e.payload.matters.length} recorded ·{" "}
                    {e.payload.matters.filter((m) => !m.resolved).length} open
                  </p>
                  <p>{e.payload.implications}</p>
                </div>
              ),
          )}
        </section>
      )}
      {requests.length > 0 && (
        <section className="group">
          <h3>External confirmations · ASA 505</h3>
          {requests.map((r) => (
            <p key={r.request.id}>
              {r.letter.party} · {r.status}
              {r.versions.length === 1 ? " · " + r.versions[0].p.outcome : ""}
            </p>
          ))}
        </section>
      )}
      {misstatements.register.length > 0 && (
        <section className="group">
          <h3>Misstatement evaluation · {misstatements.status}</h3>
          {misstatements.status !== "Reviewed" && (
            <p>
              Amounts above reflect workpapers only until the register is
              reviewed.
            </p>
          )}
          {misstatements.comparison && (
            <strong>
              Register gross exposure · {misstatements.comparison}
            </strong>
          )}
          <p>{misstatements.assessment?.conclusion}</p>
        </section>
      )}
      {leads.length > 0 && (
        <section className="group">
          <h3>Lead schedules</h3>
          {leads.map(({ group, status }) => {
            const p = group[0].payload;
            if (p.kind !== "lead") return null;
            const ledger = events.find((e) => e.id === p.ledger)?.payload;
            return (
              <p key={group[0].id}>
                {ledger?.kind === "ledger" && ledger.source} · {status}
              </p>
            );
          })}
        </section>
      )}
      {risks.length > 0 && (
        <section className="group">
          <h3>Risk and assertion coverage</h3>
          {risks.map(({ risk: r, status, steps, e, done, gaps }) => (
            <details key={e.id}>
              <summary>
                {r.area} · {status}
                {!r.retirement &&
                  " · Procedures reviewed · " + done + " of " + steps.length}
              </summary>
              <p>{r.description}</p>
              {r.retirement ? (
                <p>{r.retirement}</p>
              ) : (
                <>
                  {steps.map(({ step, stage }) => (
                    <p key={step.id}>
                      {step.assertion} · {stage} · {step.procedure}
                    </p>
                  ))}
                  {gaps.map((a) => (
                    <p key={a}>{a} needs a procedure.</p>
                  ))}
                </>
              )}
            </details>
          ))}
        </section>
      )}
      {evaluations.length > 0 && (
        <section className="group">
          <h3>Sample evaluations</h3>
          <p>
            {samplingScope
              ? "Reviewed sampling scope applies to untouched rows. All tested decisions still require review."
              : "Full transaction review remains in scope."}{" "}
            Projections are separate from workpaper adjustments.
          </p>
          {evaluations.flatMap(({ group, status }) =>
            group.map((e) => {
              const p = e.payload,
                s = events.find((v) => v.id === e.target)?.payload;
              if (p.kind !== "evaluation" || s?.kind !== "sample") return null;
              const result =
                status === "Reviewed"
                  ? project(
                      populationRows(
                        p.members,
                        new Map(events.map((v) => [v.id, v])),
                      ),
                      s,
                      p.tests,
                      p.tolerance!,
                    )
                  : null;
              return (
                <details key={e.id}>
                  <summary>
                    {s.method} · {s.size} of {s.count} · {status}
                  </summary>
                  {result && (
                    <p>
                      Projected net {money(result.net)} · Projected absolute{" "}
                      {money(result.gross)} · Tolerance {money(p.tolerance!)}
                      {result.atLimit ? " · At or above tolerance" : ""}
                    </p>
                  )}
                  <p>{p.assessment}</p>
                  <p>{p.conclusion}</p>
                </details>
              );
            }),
          )}
        </section>
      )}
      {balances.length > 0 && (
        <section className="group">
          <h3>Trial balances</h3>
          {balances.flatMap((g) =>
            g.map((e) => {
              const p = e.payload;
              if (p.kind !== "balance") return null;
              const ledger = events.find((l) => l.id === e.target)?.payload;
              const result = compare(p);
              const approved = events.find(
                (v) =>
                  v.payload.kind === "review" && v.payload.revision === e.id,
              );
              return (
                <details key={e.id}>
                  <summary>
                    {p.source} · {result.exceptions} exceptions ·{" "}
                    {g.length > 1
                      ? "Conflict"
                      : approved
                        ? "Reviewed by " + approved.by
                        : "Awaiting review"}
                  </summary>
                  <p>
                    {ledger?.kind === "ledger" && ledger.source} ·{" "}
                    {p.trial.length} trial balance accounts · {result.missing}{" "}
                    missing from trial balance
                  </p>
                  <p>{p.investigation}</p>
                  <p>{p.conclusion}</p>
                </details>
              );
            }),
          )}
        </section>
      )}
      {issues.map((t) => (
        <p key={t}>{t}</p>
      ))}
      {events
        .filter(
          (e) =>
            (e.payload.kind === "ledger" &&
              (e.payload.imbalances ||
                e.payload.rejected ||
                !e.payload.accepted)) ||
            (e.payload.kind === "batch" && e.payload.rejected.length),
        )
        .map((e) => {
          const resolution = events.find(
            (v) => v.payload.kind === "resolution" && v.payload.source === e.id,
          );
          const p = e.payload;
          return (
            <div className="group" key={e.id}>
              <strong>
                {"source" in p ? p.source : ""} · {e.at}
              </strong>
              {resolution?.payload.kind === "resolution" ? (
                <p>
                  {resolution.by} · {resolution.payload.reason}
                </p>
              ) : (
                <form
                  onSubmit={(f) => {
                    f.preventDefault();
                    append({
                      kind: "resolution",
                      source: e.id,
                      reason: String(
                        new FormData(f.currentTarget).get("reason"),
                      ),
                    });
                  }}
                >
                  <label>
                    Reconciliation and corrective work
                    <textarea name="reason" required />
                  </label>
                  <button disabled={isFrozen(events)}>Record resolution</button>
                </form>
              )}
            </div>
          );
        })}
      <p>
        {signed.length
          ? "Current assessment recorded"
          : checkpoints.length
            ? "Work has changed since the last assessment. Review again."
            : "No assessment recorded."}
      </p>
      <form
        className="group"
        onSubmit={(f) => {
          f.preventDefault();
          const fields = new FormData(f.currentTarget);
          append({
            kind: "checkpoint",
            basis,
            summary: String(fields.get("summary")),
            report: String(fields.get("report")),
            quality: String(fields.get("quality")),
          });
        }}
      >
        <label>
          Overall conclusion
          <textarea name="summary" required />
        </label>
        <label>
          Engagement quality review, independence and outstanding matters
          <textarea name="quality" required />
        </label>
        <label>
          Proposed reporting position
          <textarea name="report" required />
        </label>
        <p>
          Records an internal assessment against this revision. Changes require
          reassessment.
        </p>
        <button
          className="primary"
          disabled={isFrozen(events) || issues.length > 0 || !!signed.length}
        >
          Record assessment
        </button>
      </form>
      {checkpoints
        .slice()
        .reverse()
        .map(
          (e) =>
            e.payload.kind === "checkpoint" && (
              <details key={e.id}>
                <summary>
                  {signed.includes(e) ? "Current" : "Superseded"} · {e.by} ·{" "}
                  {e.at}
                </summary>
                <p>{e.payload.summary}</p>
                <p>{e.payload.quality}</p>
                <p>{e.payload.report}</p>
              </details>
            ),
        )}
    </>
  );
}
