import { useState, useMemo, useRef } from "react";
import { Plus } from "lucide-react";
import { AssessmentDesk, Choice, type Desk } from "./assessment-ui";
import { event, current, uuid, type Event } from "./core";
import { readiness } from "./audit";
import { save } from "./store";
import { retainedPdf } from "./retained";
import { Viewer } from "./viewer";
import {
  servicesSchema,
  proceduresSchema,
  validateProcedures,
  registerTarget,
  registerRefs,
  reports,
  relianceRoutes,
  evidenceResults,
  serviceFields,
  analysisFields,
  purposes,
  initialServices,
  initialProcedures,
  newProvider,
  newComparison,
  variance,
  coverageGap,
  type Services,
  type Procedures,
  type Provider,
  type Comparison,
} from "./procedures";
type Register = Services | Procedures;
const short = (s: string) => s.slice(0, 8);
function Copy({ source }: { source: Event }) {
  const [visible, show] = useState(false);
  const doc = useMemo(
    () =>
      source.payload.kind === "doc"
        ? { ...source.payload.value, id: source.target }
        : undefined,
    [source],
  );
  if (!doc) return null;
  return (
    <>
      <button onClick={() => show(!visible)}>
        {visible ? "Close report" : "View " + doc.name}
      </button>
      {visible && (
        <div className="replyPdf">
          <Viewer key={source.id} doc={doc} initialPage={1} />
        </div>
      )}
    </>
  );
}
function DateField({
  name,
  label,
  value,
  change,
}: {
  name: string;
  label: string;
  value: string | null;
  change: (v: string | null) => void;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type="date"
        value={value ?? ""}
        onChange={(e) => change(e.target.value || null)}
      />
    </label>
  );
}
function Note({
  name,
  label,
  value,
  change,
}: {
  name: string;
  label: string;
  value: string;
  change: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <textarea
        name={name}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
function ServiceForm({
  p,
  s,
  patch,
  documents,
  upload,
}: {
  p: Services;
  s: Provider;
  patch: (v: Partial<Provider>) => void;
  documents: Event[];
  upload: (f: File) => void;
}) {
  const note = (k: keyof typeof serviceFields) => (
    <Note
      name={k}
      label={serviceFields[k]}
      value={s[k]}
      change={(v) => patch({ [k]: v })}
    />
  );
  const doc = documents.find((v) => v.id === s.doc),
    gap = coverageGap(p, s);
  return (
    <>
      <section className="group">
        <h3>Outsourced activities</h3>
        <label>
          Service organisation
          <input
            name="provider"
            value={s.provider}
            onChange={(e) => patch({ provider: e.target.value })}
          />
        </label>
        {note("scope")}
        {note("risks")}
        {note("controls")}
        {note("understanding")}
      </section>
      <section className="group">
        <h3>Service auditor’s report</h3>
        <Choice
          name="reportType"
          label="Report used"
          value={s.reportType}
          values={reports}
          onChange={(reportType) =>
            patch({
              reportType,
              ...(reportType !== "Type 2"
                ? {
                    start: null,
                    bridge: "",
                    route: s.route === "Type 2 report" ? "Undecided" : s.route,
                  }
                : {}),
              ...(reportType === "None"
                ? {
                    end: null,
                    issued: null,
                    reference: "",
                    credentials: "",
                    coverage: "",
                    doc: null,
                  }
                : {}),
            })
          }
        />
        {s.reportType === "Type 1" && (
          <p>
            Use Type 1 for design and implementation at a point in time. Obtain
            separate evidence to rely on operating effectiveness.
          </p>
        )}
        {s.reportType !== "None" && (
          <>
            <div className="lawPair">
              {s.reportType === "Type 2" && (
                <DateField
                  name="start"
                  label="Testing from"
                  value={s.start}
                  change={(start) => patch({ start })}
                />
              )}
              <DateField
                name="end"
                label={s.reportType === "Type 2" ? "Testing through" : "As at"}
                value={s.end}
                change={(end) => patch({ end })}
              />
              <DateField
                name="issued"
                label="Report issued"
                value={s.issued}
                change={(issued) => patch({ issued })}
              />
            </div>
            {gap && (
              <p role="status">
                <strong>{gap}</strong> · Evaluate additional evidence.
              </p>
            )}
            {s.reportType === "Type 2" && note("bridge")}
            {note("reference")}
            <label>
              Attach assurance report
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) upload(f);
                  e.target.value = "";
                }}
              />
            </label>
            {documents.length > 0 && (
              <label>
                Retained report
                <select
                  name="doc"
                  value={s.doc ?? ""}
                  onChange={(e) => patch({ doc: e.target.value || null })}
                >
                  <option value="">No PDF attached</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.payload.kind === "doc" && d.payload.value.name} ·{" "}
                      {short(d.id)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {doc && <Copy key={doc.id} source={doc} />}
            {note("credentials")}
            {note("coverage")}
          </>
        )}
      </section>
      <section className="group">
        <h3>Reliance and evidence</h3>
        {note("complementary")}
        {note("subservice")}
        <Choice
          name="route"
          label="Basis for relying on operating effectiveness"
          values={relianceRoutes.filter(
            (v) => v !== "Type 2 report" || s.reportType === "Type 2",
          )}
          value={s.route}
          onChange={(route) => patch({ route })}
        />
        {note("testing")}
        {note("response")}
        {note("enquiries")}
        <Choice
          name="evidence"
          label="Audit evidence"
          values={evidenceResults}
          value={s.evidence}
          onChange={(evidence) => patch({ evidence })}
        />
        {s.evidence === "Insufficient" && (
          <p>
            Reassess the scope limitation and proposed opinion under ASA 705.
          </p>
        )}
        {note("impact")}
      </section>
    </>
  );
}
function Difference({ c }: { c: Comparison }) {
  const v = variance(c);
  return (
    <p role="status">
      {v ? (
        <>
          <strong>Difference · AUD {v.difference}</strong> ·{" "}
          {v.exceeded ? "Above threshold" : "Within threshold"}
          {c.inconsistent ? " · Inconsistent information" : ""}
          {v.investigate
            ? c.enquiry.trim() && c.corroboration.trim()
              ? " · Investigation documented"
              : " · Investigate"
            : ""}
        </>
      ) : (
        "Enter three AUD amounts, including a non-negative threshold, to calculate the difference."
      )}
    </p>
  );
}
function ComparisonForm({
  c,
  patch,
}: {
  c: Comparison;
  patch: (v: Partial<Comparison>) => void;
}) {
  const note = (k: keyof typeof analysisFields) => (
    <Note
      name={k}
      label={analysisFields[k]}
      value={c[k]}
      change={(v) => patch({ [k]: v })}
    />
  );
  return (
    <>
      <section className="group">
        <h3>Design</h3>
        <div className="lawPair">
          <Choice
            name="purpose"
            label="Purpose"
            values={purposes}
            value={c.purpose}
            onChange={(purpose) => patch({ purpose })}
          />
          <DateField
            name="performed"
            label="Performed on"
            value={c.performed}
            change={(performed) => patch({ performed })}
          />
        </div>
        {note("area")}
        {note("suitability")}
        {note("reliability")}
        {note("basis")}
        {note("tolerance")}
      </section>
      <section className="group">
        <h3>Expected and recorded amounts</h3>
        <div className="lawPair">
          {(["expected", "limit", "actual"] as const).map((k, i) => (
            <label key={k}>
              {["Expected", "Acceptable difference", "Actual"][i]} · AUD
              <input
                name={k}
                value={c[k]}
                onChange={(e) => patch({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        {note("source")}
        <label>
          <input
            type="checkbox"
            name="inconsistent"
            checked={c.inconsistent}
            onChange={(e) => patch({ inconsistent: e.target.checked })}
          />{" "}
          Inconsistent with other information
        </label>
        <Difference c={c} />
      </section>
      <section className="group">
        <h3>Investigation and conclusion</h3>
        {note("enquiry")}
        {note("corroboration")}
        {note("result")}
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
  base: Register;
  parents: string[];
  stop: () => void;
}) {
  const { events, actor } = desk,
    eng = events[0].eng;
  const [p, set] = useState<Register>({ ...base, resolution: "" }),
    [index, pick] = useState(0),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [pending, attach] = useState<Event[]>([]);
  const notice = useRef<HTMLParagraphElement>(null);
  const a = useMemo(() => readiness(events), [events]),
    approved = useMemo(() => current(events).approved, [events]);
  const papers = a.papers
    .filter((g) => g.length === 1 && !a.invalid.has(g[0].target))
    .flat()
    .filter(
      (v) =>
        v.payload.kind === "paper" && v.payload.ready && approved.has(v.id),
    );
  const versions = a[p.kind].versions,
    changed =
      versions.length !== parents.length ||
      versions.some((v) => !parents.includes(v.id));
  const documents = [...events, ...pending].filter(
    (v) => v.payload.kind === "doc" && v.payload.value.servicePages,
  );
  const labels =
    p.kind === "services"
      ? p.providers.map((s) => s.provider)
      : p.comparisons.map((c) => c.area);
  const item = p.kind === "services" ? "organisation" : "comparison";
  function change(next: Register) {
    fail("");
    set(next);
  }
  function add() {
    pick(labels.length);
    change(
      p.kind === "services"
        ? { ...p, providers: [...p.providers, newProvider(uuid())] }
        : { ...p, comparisons: [...p.comparisons, newComparison(uuid())] },
    );
  }
  function remove() {
    pick(Math.max(0, index - 1));
    change(
      p.kind === "services"
        ? { ...p, providers: p.providers.filter((_, i) => i !== index) }
        : { ...p, comparisons: p.comparisons.filter((_, i) => i !== index) },
    );
  }
  function updateProvider(part: Partial<Provider>) {
    if (p.kind === "services")
      change({
        ...p,
        providers: p.providers.map((v, i) =>
          i === index ? { ...v, ...part } : v,
        ),
      });
  }
  function alert(e: unknown) {
    fail(e instanceof Error ? e.message : String(e));
    requestAnimationFrame(() => notice.current?.focus());
  }
  async function upload(file: File) {
    wait(true);
    try {
      const doc = await retainedPdf(
        file,
        eng,
        actor,
        documents,
        "servicePages",
      );
      if (!documents.includes(doc)) attach([...pending, doc]);
      updateProvider({ doc: doc.id });
    } catch (e) {
      alert(e);
    } finally {
      wait(false);
    }
  }
  async function submit(ready: boolean) {
    wait(true);
    try {
      const schema = p.kind === "services" ? servicesSchema : proceduresSchema;
      const parsed = schema.safeParse({ ...p, ready });
      if (!parsed.success) throw Error(parsed.error.issues[0].message);
      const v = event(
        eng,
        parsed.data,
        registerTarget(eng, p.kind),
        parents,
        actor,
      );
      validateProcedures(
        v,
        new Map([...events, ...pending].map((e) => [e.id, e])),
      );
      if (ready && !papers.some((w) => w.id === p.paper))
        throw Error("Select a current reviewed workpaper.");
      const refs = new Set(registerRefs(p));
      await save([...pending.filter((d) => refs.has(d.id)), v]);
      stop();
    } catch (e) {
      alert(e);
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy}>
      <section className="group">
        <h3>Audit period</h3>
        <div className="lawPair">
          {p.kind === "services" && (
            <DateField
              name="periodStart"
              label="Period start"
              value={p.periodStart}
              change={(periodStart) => change({ ...p, periodStart })}
            />
          )}
          <DateField
            name="periodEnd"
            label="Period end"
            value={p.periodEnd}
            change={(periodEnd) => change({ ...p, periodEnd })}
          />
          <DateField
            name="reportDate"
            label="Proposed report date"
            value={p.reportDate}
            change={(reportDate) => change({ ...p, reportDate })}
          />
        </div>
        <p>
          {p.kind === "services"
            ? "Include relevant subservice organisations excluded from the primary report."
            : "Include an overall review near the end of the audit. Set expectations and thresholds independently before comparing actuals."}
        </p>
        <div className="qActions">
          <button onClick={add}>
            <Plus />
            Add {item}
          </button>
        </div>
        {labels.length > 0 && (
          <label>
            Selected {item}
            <select
              name="item"
              value={index}
              onChange={(e) => pick(Number(e.target.value))}
            >
              {labels.map((v, i) => (
                <option key={i} value={i}>
                  {i + 1} · {v.slice(0, 80) || "Untitled"}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>
      {p.kind === "services"
        ? p.providers[index] && (
            <ServiceForm
              p={p}
              s={p.providers[index]}
              patch={updateProvider}
              documents={documents}
              upload={upload}
            />
          )
        : p.comparisons[index] && (
            <ComparisonForm
              c={p.comparisons[index]}
              patch={(part) =>
                change({
                  ...p,
                  comparisons: p.comparisons.map((v, i) =>
                    i === index ? { ...v, ...part } : v,
                  ),
                })
              }
            />
          )}
      {!!labels.length && (
        <details key={index + "-" + labels.length} className="group">
          <summary>Remove {item}</summary>
          <p>
            This removes the selected item from this draft. Saved revisions
            remain in history.
          </p>
          <button onClick={remove}>Confirm removal</button>
        </details>
      )}
      <section className="group">
        <h3>Overall conclusion</h3>
        <label>
          Supporting workpaper
          <select
            name="paper"
            value={p.paper ?? ""}
            onChange={(e) => change({ ...p, paper: e.target.value || null })}
          >
            <option value="">Select a reviewed workpaper</option>
            {p.paper && !papers.some((w) => w.id === p.paper) && (
              <option value={p.paper}>Reassess · {short(p.paper)}</option>
            )}
            {papers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.payload.kind === "paper" && w.payload.title} · {short(w.id)}
              </option>
            ))}
          </select>
        </label>
        <Note
          name="conclusion"
          label={
            p.kind === "services"
              ? "Evidence sufficiency and reporting implications"
              : "Consistency of the financial report with your understanding of the entity"
          }
          value={p.conclusion}
          change={(conclusion) => change({ ...p, conclusion })}
        />
        {parents.length > 1 && (
          <Note
            name="resolution"
            label="Reconciliation of competing revisions"
            value={p.resolution}
            change={(resolution) => change({ ...p, resolution })}
          />
        )}
      </section>
      {changed && (
        <p>
          Another revision arrived. Save your draft to preserve both versions,
          then reconcile them.
        </p>
      )}
      {error && (
        <p ref={notice} role="alert" tabIndex={-1}>
          {error}
        </p>
      )}
      <div className="qActions">
        <button
          className="primary"
          disabled={changed}
          onClick={() => submit(true)}
        >
          Submit for review
        </button>
        <button onClick={() => submit(false)}>Save draft</button>
        <button onClick={stop}>Cancel</button>
      </div>
    </fieldset>
  );
}
function notes<T extends string>(
  labels: Record<T, string>,
  row: Record<NoInfer<T>, string>,
) {
  return (Object.keys(labels) as T[]).map(
    (k) =>
      row[k] && (
        <p key={k}>
          <small>{labels[k]}</small>
          {row[k]}
        </p>
      ),
  );
}
function Details({ p, events }: { p: Register; events: Event[] }) {
  const paper = events.find((v) => v.id === p.paper)?.payload;
  return (
    <>
      <p>
        {p.kind === "services"
          ? "Period start " + (p.periodStart ?? "—") + " · "
          : ""}
        Period end {p.periodEnd ?? "—"} · Proposed report {p.reportDate ?? "—"}
      </p>
      {p.kind === "services"
        ? p.providers.map((s, i) => {
            const d = events.find((v) => v.id === s.doc);
            return (
              <section className="group" key={s.id}>
                <h3>
                  {i + 1} · {s.provider || "Untitled organisation"}
                </h3>
                <p>
                  {s.route} · Evidence {s.evidence}
                </p>
                {s.reportType !== "None" && (
                  <p>
                    {s.reportType} · {s.start && s.start + " to "}
                    {s.end ?? "—"} · Issued {s.issued ?? "—"}
                    {coverageGap(p, s) && " · " + coverageGap(p, s)}
                  </p>
                )}
                {d && <Copy source={d} />}
                {notes(serviceFields, s)}
              </section>
            );
          })
        : p.comparisons.map((c, i) => (
            <section className="group" key={c.id}>
              <h3>
                {i + 1} · {c.purpose} · {c.performed ?? "—"}
              </h3>
              <p>
                Expected {c.expected || "—"} · Actual {c.actual || "—"} ·
                Threshold {c.limit || "—"} AUD
              </p>
              <Difference c={c} />
              {notes(analysisFields, c)}
            </section>
          ))}
      <section className="group">
        <h3>Overall conclusion</h3>
        <p>{p.conclusion || "Pending"}</p>
        {p.paper && (
          <p>
            Workpaper · {paper?.kind === "paper" && paper.title} ·{" "}
            {short(p.paper)}
          </p>
        )}
        {p.resolution && <p>Reconciliation · {p.resolution}</p>}
      </section>
    </>
  );
}
export function ServicesDesk(desk: Desk) {
  return (
    <AssessmentDesk<Services>
      desk={desk}
      kind="services"
      title="Service organisations"
      standard="ASA 402"
      startLabel="Start service register"
      reviseLabel="Revise services"
      description="Assess outsourced activities, user controls, assurance reports and remaining evidence gaps."
      initial={initialServices}
      Editor={Editor}
      Details={Details}
    />
  );
}
export function ProceduresDesk(desk: Desk) {
  return (
    <AssessmentDesk<Procedures>
      desk={desk}
      kind="procedures"
      title="Analytical procedures"
      standard="ASA 520"
      startLabel="Start analytical procedures"
      reviseLabel="Revise procedures"
      description="Compare recorded amounts with independent expectations, investigate differences and conclude on the financial report."
      initial={initialProcedures}
      Editor={Editor}
      Details={Details}
    />
  );
}
