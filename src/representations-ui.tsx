import { useMemo, useRef, useState } from "react";
import { CalendarClock, Download, FileCheck2, Mail, Plus } from "lucide-react";
import { current, event, uuid, type Event } from "./core";
import { readiness } from "./audit";
import { Sign, type Props } from "./engagement";
import { identity } from "./quality";
import { download } from "./files";
import { hash, encode } from "./bytes";
import { openPdf } from "./pdf";
import { Viewer } from "./viewer";
import { save } from "./store";
import { managementLetter } from "./representation-letter";
import {
  disclaimer,
  forms,
  initialRepresentations,
  integrity,
  newClause,
  outstanding,
  progress,
  representationSchema,
  representationTarget,
  requestIssue,
  responses,
  starters,
  validateRepresentations,
  type Clause,
  type Source,
  type Representations,
} from "./representations";

type Desk = Props & {
  canPrepare: boolean;
  canReview: boolean;
  open: (v: "Workpapers" | "Reporting" | "Finalisation") => void;
};
type Draft = { base: Representations; parents: string[] };
const tabs = ["Letter", "Responses", "Evaluation"] as const;
const assessments = {
  authority:
    "Responsibilities and knowledge of management and governance signers",
  terms: "How the wording agrees to the terms of the audit engagement",
  other: "Other applicable standards, assertions and coverage decisions",
  reliability:
    "Competence, integrity, ethics, diligence and contradictory evidence",
  timing: "Coverage of all periods and proximity to the report date",
  implications:
    "Implications for other evidence, governance communication and the opinion",
  conclusion: "Conclusion and actions taken",
};
const short = (id: string) => id.slice(0, 8);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function Summary({ p }: { p: Representations }) {
  return (
    <>
      <div className="qSteps">
        <div>
          <Mail />
          <small>Request</small>
          <strong>{progress(p, today())}</strong>
        </div>
        <div>
          <CalendarClock />
          <small>Due date</small>
          <strong>{p.due ?? "Not set"}</strong>
        </div>
        <div>
          <FileCheck2 />
          <small>Outstanding</small>
          <strong>
            {outstanding(p).length} of {p.clauses.length}
          </strong>
        </div>
      </div>
      {disclaimer(p) && (
        <p className="conflict">
          ASA 580 paragraph 20 requires a disclaimer of opinion. Address the
          evidence limitation in Reporting.
        </p>
      )}
    </>
  );
}
function documentOf(e?: Event) {
  return e?.payload.kind === "doc" && e.payload.value.representationPages
    ? { ...e.payload.value, id: e.target }
    : undefined;
}
function Preview({ source, page }: { source: Event; page: number }) {
  const doc = useMemo(() => documentOf(source), [source]);
  if (!doc) return null;
  return (
    <div className="replyPdf">
      <Viewer key={source.id + page} doc={doc} initialPage={page} />
    </div>
  );
}
function Details({
  p,
  events,
  entity,
  id,
}: {
  p: Representations;
  events: Event[];
  entity: string;
  id: string;
}) {
  const [error, fail] = useState(""),
    [preview, show] = useState<{ doc: string; page: number }>();
  const byId = new Map(events.map((v) => [v.id, v]));
  const paper = byId.get(p.paper ?? "")?.payload;
  const chosen = byId.get(preview?.doc ?? "");
  async function exportLetter() {
    try {
      await download(
        "Representation-letter-" + short(id) + ".docx",
        await managementLetter(p, entity, id),
      );
    } catch (e) {
      fail(message(e));
    }
  }
  return (
    <>
      <Summary p={p} />
      <section className="group">
        <div className="heading">
          <h3>Management representation letter</h3>
          {!requestIssue(p) && (
            <button onClick={exportLetter}>
              <Download />
              Download Word draft
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <p>
          <small>Addressed to</small>
          {p.auditor || "Pending"}
        </p>
        <p>
          <small>Requested signers</small>
          {p.management || "Pending"}
        </p>
        <p>
          {p.periods} · {p.framework}
          <br />
          Period end {p.periodEnd ?? "pending"} · Proposed report{" "}
          {p.reportDate ?? "pending"}
        </p>
        <p>
          <small>Dispatch and follow-up</small>
          {p.sent ?? "Not sent"} {p.dispatch}
          <br />
          {p.followUp}
        </p>
        {p.resolution && <p>Reconciliation · {p.resolution}</p>}
      </section>
      <h3>Requested representations</h3>
      {p.clauses.map((c, i) => (
        <details className="group" key={i}>
          <summary>
            <strong>{c.reference || "Additional request"}</strong> · {c.status}
          </summary>
          <p>{c.wording}</p>
          <p>{c.assessment}</p>
          {c.doc && (
            <button onClick={() => show({ doc: c.doc!, page: c.page })}>
              View {documentOf(byId.get(c.doc))?.name} · page {c.page}
            </button>
          )}
        </details>
      ))}
      {chosen && preview && (
        <section
          className="group"
          ref={(n) => {
            if (n) n.scrollIntoView({ block: "nearest" });
          }}
        >
          <button onClick={() => show(undefined)}>Close evidence</button>
          <Preview source={chosen} page={preview.page} />
        </section>
      )}
      {p.sources.map((s) => {
        const doc = documentOf(byId.get(s.doc));
        return (
          <details className="group" key={s.doc}>
            <summary>
              {s.form} · {doc?.name}
            </summary>
            <p>
              Dated {s.signed ?? "pending"} · Received {s.received ?? "pending"}
            </p>
            <p>{s.signers}</p>
            <p>{s.basis}</p>
            <p>SHA-256 · {doc?.hash}</p>
            <button onClick={() => show({ doc: s.doc, page: 1 })}>
              Inspect document
            </button>
          </details>
        );
      })}
      <details className="group">
        <summary>Evidence evaluation · {p.integrity}</summary>
        {Object.entries(assessments).map(([k, label]) => (
          <p key={k}>
            <small>{label}</small>
            {p[k as keyof typeof assessments] || "Pending"}
          </p>
        ))}
        <p>
          Workpaper ·{" "}
          {paper?.kind === "paper"
            ? paper.title + " · " + short(p.paper!)
            : "Pending"}
        </p>
      </details>
    </>
  );
}
function Editor({
  desk,
  base,
  parents,
  stop,
}: { desk: Desk; stop: () => void } & Draft) {
  const { events, actor } = desk;
  const [p, set] = useState({ ...base, resolution: "" }),
    [tab, choose] = useState<(typeof tabs)[number]>(tabs[0]),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [pending, attach] = useState<Event[]>([]),
    [preview, show] = useState<{ doc: string; page: number }>();
  const notice = useRef<HTMLParagraphElement>(null);
  const eng = events[0].eng;
  const audit = useMemo(() => readiness(events), [events]);
  const approved = useMemo(() => current(events).approved, [events]);
  const papers = audit.papers
    .filter((g) => g.length === 1 && !audit.invalid.has(g[0].target))
    .flat()
    .filter(
      (v) =>
        v.payload.kind === "paper" && v.payload.ready && approved.has(v.id),
    );
  const byId = new Map([...events, ...pending].map((v) => [v.id, v]));
  const available = events.filter(
    (v) => documentOf(v) && !p.sources.some((s) => s.doc === v.id),
  );
  const chosen = byId.get(preview?.doc ?? "");
  const versions = audit.representations.versions;
  const changed =
    versions.length !== parents.length ||
    versions.some((v) => !parents.includes(v.id));
  function change(patch: Partial<Representations>) {
    fail("");
    set((v) => ({ ...v, ...patch }));
  }
  function update(i: number, patch: Partial<Clause>) {
    change({
      clauses: p.clauses.map((v, j) => (i === j ? { ...v, ...patch } : v)),
    });
  }
  function updateSource(i: number, patch: Partial<Source>) {
    change({
      sources: p.sources.map((v, j) => (i === j ? { ...v, ...patch } : v)),
    });
  }
  function problem(e: unknown) {
    fail(message(e));
    requestAnimationFrame(() => notice.current?.focus());
  }
  function addSource(doc: string) {
    if (p.sources.some((s) => s.doc === doc))
      throw Error("This PDF is already attached.");
    change({
      sources: [
        ...p.sources,
        {
          doc,
          form: forms[0],
          signed: null,
          received: null,
          signers: "",
          basis: "",
        },
      ],
    });
  }
  async function upload(file: File) {
    wait(true);
    fail("");
    try {
      if (file.size > 20000000) throw Error("Use a PDF up to 20 MB.");
      const raw = new Uint8Array(await file.arrayBuffer()),
        digest = await hash(raw);
      const existing = [...byId.values()].find(
        (v) => documentOf(v)?.hash === digest,
      );
      if (existing) {
        addSource(existing.id);
        return;
      }
      const data = encode(raw),
        pdf = await openPdf(data),
        pages = pdf.numPages;
      await pdf.loadingTask.destroy();
      const doc = event(
        eng,
        {
          kind: "doc",
          value: {
            name: file.name,
            hash: digest,
            data,
            representationPages: pages,
            engine: "PDF.js",
            supplier: "",
            date: "",
            invoice: "",
            currency: "",
            cents: 0,
            abn: "",
            gst: "",
          },
        },
        uuid(),
        [],
        actor,
      );
      attach([...pending, doc]);
      addSource(doc.id);
    } catch (e) {
      problem(e);
    } finally {
      wait(false);
    }
  }
  function removeSource(doc: string) {
    show(undefined);
    change({
      sources: p.sources.filter((s) => s.doc !== doc),
      clauses: p.clauses.map((c) =>
        c.doc === doc ? { ...c, doc: null, page: 1, status: "Pending" } : c,
      ),
    });
  }
  async function submit(ready: boolean) {
    wait(true);
    fail("");
    try {
      const result = representationSchema.safeParse({ ...p, ready });
      if (!result.success) throw Error(result.error.issues[0].message);
      const v = event(
        eng,
        result.data,
        representationTarget(eng),
        parents,
        actor,
      );
      validateRepresentations(v, byId);
      if (ready && !papers.some((w) => w.id === p.paper))
        throw Error("Select a current independently reviewed workpaper.");
      await save([
        ...pending.filter((d) => p.sources.some((s) => s.doc === d.id)),
        v,
      ]);
      stop();
    } catch (e) {
      problem(e);
    } finally {
      wait(false);
    }
  }
  function date(
    key: "due" | "periodEnd" | "reportDate" | "sent",
    label: string,
  ) {
    return (
      <label>
        {label}
        <input
          type="date"
          name={key}
          value={p[key] ?? ""}
          onChange={(e) => change({ [key]: e.target.value || null })}
        />
      </label>
    );
  }
  function area(
    key:
      | keyof typeof assessments
      | "management"
      | "periods"
      | "dispatch"
      | "followUp"
      | "resolution",
    label: string,
  ) {
    return (
      <label key={key}>
        {label}
        <textarea
          name={key}
          value={p[key]}
          onChange={(e) => change({ [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <fieldset disabled={busy || !desk.canPrepare}>
      <div className="switchView">
        {tabs.map((v) => (
          <button key={v} aria-pressed={v === tab} onClick={() => choose(v)}>
            {v}
          </button>
        ))}
      </div>
      {tab === "Letter" && (
        <>
          <section className="group">
            <h3>Management letter · ASA 580</h3>
            <p>
              Save a draft to download an editable Word letter. Review it
              against the engagement terms before dispatch. Sending is manual.
            </p>
            <label>
              Auditor or firm addressed
              <input
                name="auditor"
                value={p.auditor}
                onChange={(e) => change({ auditor: e.target.value })}
              />
            </label>
            {area(
              "management",
              "Requested signers and positions · one per line",
            )}
            <label>
              Reporting framework
              <input
                name="framework"
                value={p.framework}
                onChange={(e) => change({ framework: e.target.value })}
              />
            </label>
            {area(
              "periods",
              "Financial reports and all periods covered, including comparatives",
            )}
            <div className="riskGrid">
              {date("periodEnd", "Period end")}
              {date("reportDate", "Proposed report date")}
              {date("due", "Response due")}
            </div>
          </section>
          <h3>Requested wording</h3>
          <p>
            Tailor the three core items and consider all other applicable
            requirements. Editing an item reopens its response.
          </p>
          {p.clauses.map((c, i) => (
            <section className="group" key={i}>
              {i < 3 ? (
                <h3>{c.reference}</h3>
              ) : (
                <label>
                  Item reference
                  <input
                    name={"reference" + i}
                    value={c.reference}
                    onChange={(e) =>
                      update(i, {
                        reference: e.target.value,
                        status: "Pending",
                      })
                    }
                  />
                </label>
              )}
              <label>
                Letter text · item {i + 1}
                <textarea
                  name={"wording" + i}
                  value={c.wording}
                  onChange={(e) =>
                    update(i, { wording: e.target.value, status: "Pending" })
                  }
                />
              </label>
              {i >= 3 && (
                <button
                  onClick={() =>
                    change({ clauses: p.clauses.filter((_, j) => j !== i) })
                  }
                >
                  Remove request
                </button>
              )}
            </section>
          ))}
          <div className="riskGrid">
            <label>
              Additional representations
              <select
                name="starter"
                value=""
                disabled={p.clauses.length >= 100}
                onChange={(e) => {
                  const v = starters[Number(e.target.value)];
                  if (v)
                    change({ clauses: [...p.clauses, newClause(v[0], v[1])] });
                }}
              >
                <option value="">Choose sample wording</option>
                {starters.map(([key], i) => (
                  <option key={key} value={i}>
                    {key}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={p.clauses.length >= 100}
              onClick={() =>
                change({ clauses: [...p.clauses, newClause("", "")] })
              }
            >
              <Plus />
              Custom request
            </button>
          </div>
        </>
      )}
      {tab === "Responses" && (
        <>
          <Summary p={p} />
          <section className="group">
            <h3>Request tracking</h3>
            {date("sent", "Date requested")}
            {area("dispatch", "Delivery method, recipient and reference")}
            {area(
              "followUp",
              "Reminders, discussions with management and investigation of exceptions",
            )}
          </section>
          <section className="group">
            <h3>Response evidence</h3>
            <p>
              Import a signed letter or a qualifying statutory statement. Check
              the original and signers. PDFs are saved with this revision.
            </p>
            <label>
              Response PDF
              <input
                type="file"
                accept=".pdf"
                disabled={p.sources.length >= 20}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) upload(file);
                }}
              />
            </label>
            {!!available.length && (
              <label>
                Previously saved evidence
                <select
                  value=""
                  disabled={p.sources.length >= 20}
                  onChange={(e) => addSource(e.target.value)}
                >
                  <option value="">Select PDF</option>
                  {available.map((v) => (
                    <option key={v.id} value={v.id}>
                      {documentOf(v)?.name} · {short(v.id)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
          {p.sources.map((s, i) => {
            const doc = documentOf(byId.get(s.doc));
            return (
              <section className="group" key={s.doc}>
                <h3>
                  {doc?.name} · {doc?.representationPages} pages
                </h3>
                <label>
                  Form of evidence
                  <select
                    name={"form" + i}
                    value={s.form}
                    onChange={(e) =>
                      updateSource(i, {
                        form: e.target.value as Source["form"],
                      })
                    }
                  >
                    {forms.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <div className="riskGrid">
                  <label>
                    Date signed or published
                    <input
                      type="date"
                      name={"signed" + i}
                      value={s.signed ?? ""}
                      onChange={(e) =>
                        updateSource(i, { signed: e.target.value || null })
                      }
                    />
                  </label>
                  <label>
                    Date received
                    <input
                      type="date"
                      name={"received" + i}
                      value={s.received ?? ""}
                      onChange={(e) =>
                        updateSource(i, { received: e.target.value || null })
                      }
                    />
                  </label>
                </div>
                <label>
                  Signers and capacities
                  <textarea
                    name={"signers" + i}
                    value={s.signers}
                    onChange={(e) =>
                      updateSource(i, { signers: e.target.value })
                    }
                  />
                </label>
                <label>
                  {s.form === forms[0]
                    ? "Addressee, signature checks and authenticity"
                    : "Legal requirement and basis for substituting a public statement"}
                  <textarea
                    name={"basis" + i}
                    value={s.basis}
                    onChange={(e) => updateSource(i, { basis: e.target.value })}
                  />
                </label>
                <div className="qActions">
                  <button onClick={() => show({ doc: s.doc, page: 1 })}>
                    Inspect PDF
                  </button>
                  <button onClick={() => removeSource(s.doc)}>
                    Remove source
                  </button>
                </div>
              </section>
            );
          })}
          {p.clauses.map((c, i) => (
            <section className="group repItem" key={i}>
              <h3>{c.reference}</h3>
              <p>{c.wording}</p>
              <label>
                Response
                <select
                  name={"status" + i}
                  value={c.status}
                  onChange={(e) => {
                    const status = e.target.value as Clause["status"];
                    update(i, {
                      status,
                      ...(status === "Not provided"
                        ? { doc: null, page: 1 }
                        : {}),
                    });
                  }}
                >
                  {responses.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {c.status !== "Not provided" && (
                <div className="riskGrid">
                  <label>
                    Source PDF
                    <select
                      name={"source" + i}
                      value={c.doc ?? ""}
                      onChange={(e) =>
                        update(i, { doc: e.target.value || null, page: 1 })
                      }
                    >
                      <option value="">Select PDF</option>
                      {p.sources.map((v) => (
                        <option key={v.doc} value={v.doc}>
                          {documentOf(byId.get(v.doc))?.name} · {short(v.doc)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Evidence page
                    <input
                      type="number"
                      name={"page" + i}
                      min={1}
                      max={
                        documentOf(byId.get(c.doc ?? ""))?.representationPages
                      }
                      value={c.page || ""}
                      onChange={(e) =>
                        update(i, { page: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
              )}
              {c.doc && (
                <button onClick={() => show({ doc: c.doc!, page: c.page })}>
                  Inspect page
                </button>
              )}
              <label>
                Corroborating evidence, inconsistencies and resolution
                <textarea
                  name={"assessment" + i}
                  value={c.assessment}
                  onChange={(e) => update(i, { assessment: e.target.value })}
                />
              </label>
            </section>
          ))}
          {chosen && preview && (
            <section
              className="group"
              ref={(n) => {
                if (n) n.scrollIntoView({ block: "nearest" });
              }}
            >
              <button onClick={() => show(undefined)}>Close evidence</button>
              <Preview source={chosen} page={preview.page} />
            </section>
          )}
        </>
      )}
      {tab === "Evaluation" && (
        <>
          <Summary p={p} />
          <section className="group">
            <h3>Authority and coverage</h3>
            {(["authority", "terms", "other", "timing"] as const).map((k) =>
              area(k, assessments[k]),
            )}
          </section>
          <section className="group">
            <h3>Reliability and reporting</h3>
            <p>
              Written representations need corroboration. Consider the effect of
              unreliable or missing responses on other evidence and the
              auditor’s opinion.
            </p>
            <label>
              Management integrity
              <select
                name="integrity"
                value={p.integrity}
                onChange={(e) =>
                  change({
                    integrity: e.target.value as Representations["integrity"],
                  })
                }
              >
                {integrity.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {(["reliability", "implications", "conclusion"] as const).map((k) =>
              area(k, assessments[k]),
            )}
            <label>
              Supporting workpaper
              <select
                name="paper"
                value={p.paper ?? ""}
                onChange={(e) => change({ paper: e.target.value || null })}
              >
                <option value="">Select a reviewed workpaper</option>
                {p.paper && !papers.some((w) => w.id === p.paper) && (
                  <option value={p.paper}>Reassess · {short(p.paper)}</option>
                )}
                {papers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.payload.kind === "paper" && w.payload.title} ·{" "}
                    {short(w.id)}
                  </option>
                ))}
              </select>
            </label>
          </section>
        </>
      )}
      {parents.length > 1 &&
        area("resolution", "How did you reconcile the competing revisions?")}
      {changed && (
        <p>
          New work arrived. Save a separate draft and reconcile both revisions.
        </p>
      )}
      {error && (
        <p ref={notice} tabIndex={-1} role="alert">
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
        <button onClick={() => submit(false)}>Save letter draft</button>
        <button onClick={stop}>Cancel</button>
      </div>
    </fieldset>
  );
}
export function RepresentationsDesk(desk: Desk) {
  const { events, actor, open, canPrepare, canReview } = desk;
  const { representations, closing, reporting } = readiness(events);
  const { versions, status } = representations;
  const [draft, edit] = useState<Draft>(),
    [expanded, expand] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const root = events.find((v) => v.payload.kind === "eng")?.payload;
  const entity = root?.kind === "eng" ? root.name : "Audited entity";
  const history = events.filter(
    (v) => v.payload.kind === "representations" && !versions.includes(v),
  );
  function start(base: Representations) {
    edit({ base, parents: versions.map((v) => v.id) });
    top.current?.scrollIntoView();
  }
  function prepare() {
    const p = initialRepresentations(),
      report =
        reporting.group.length === 1 ? reporting.group[0].payload : undefined,
      c = closing.status === "Reviewed" ? closing.group[0].payload : undefined;
    if (report?.kind === "report") {
      p.periodEnd = report.periodEnd;
      p.reportDate = report.reportDate;
      p.framework = report.framework;
    }
    if (c?.kind === "closing") {
      p.periodEnd = c.periodEnd;
      p.reportDate = c.report;
    }
    p.due = p.reportDate;
    start(p);
  }
  return (
    <div className="quality reps" ref={top}>
      <div className="heading">
        <h2>Written representations</h2>
        <b className="riskStatus">{draft ? "Editing" : status}</b>
      </div>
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
          {!versions.length && (
            <section className="group">
              <h3>Management representation letter · ASA 580</h3>
              <p>
                Tailor the letter, track outstanding responses and link each
                item to the signed evidence. Once saved, this assessment
                requires independent review before reporting.
              </p>
              <div className="qActions">
                {canPrepare && (
                  <button className="primary" onClick={prepare}>
                    Prepare letter
                  </button>
                )}
                {(["Workpapers", "Finalisation", "Reporting"] as const).map(
                  (v) => (
                    <button key={v} onClick={() => open(v)}>
                      {v}
                    </button>
                  ),
                )}
              </div>
            </section>
          )}
          {status === "Conflict" && (
            <p>
              Compare both versions, choose a starting point and explain how the
              requests and evidence were reconciled.
            </p>
          )}
          {["Reassess", "Pending source review"].includes(status) && (
            <p>
              Revisit the supporting workpaper and select a current reviewed
              revision.
            </p>
          )}
          {versions.map(
            (e) =>
              e.payload.kind === "representations" && (
                <article key={e.id}>
                  <div className="heading">
                    <h3>
                      {e.by} · {new Date(e.at).toLocaleString()}
                    </h3>
                    {canPrepare && (
                      <button
                        onClick={() => {
                          if (e.payload.kind === "representations")
                            start(e.payload);
                        }}
                      >
                        {versions.length > 1
                          ? "Use this version"
                          : "Revise letter"}
                      </button>
                    )}
                  </div>
                  <Details
                    p={e.payload}
                    events={events}
                    entity={entity}
                    id={e.id}
                  />
                  {(status === "Reviewed" ||
                    (status === "Awaiting review" && canReview)) &&
                    (status === "Reviewed" ||
                    identity(e.by) !== identity(actor) ? (
                      <Sign {...desk} e={e} />
                    ) : (
                      <p>Another auditor must review this revision.</p>
                    ))}
                </article>
              ),
          )}
          {history.length > 0 && (
            <details onToggle={(e) => expand(e.currentTarget.open)}>
              <summary>Previous revisions · {history.length}</summary>
              {expanded &&
                history.map(
                  (e) =>
                    e.payload.kind === "representations" && (
                      <details key={e.id}>
                        <summary>
                          {e.by} · {e.at}
                        </summary>
                        <Details
                          p={e.payload}
                          events={events}
                          entity={entity}
                          id={e.id}
                        />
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
