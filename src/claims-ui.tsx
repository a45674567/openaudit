import { useMemo, useRef, useState } from "react";
import {
  Briefcase,
  CalendarClock,
  Download,
  Plus,
  Landmark,
} from "lucide-react";
import { current, event, money, uuid, type Event } from "./core";
import { readiness } from "./audit";
import { AssessmentDesk, Choice, type Desk } from "./assessment-ui";
import { save } from "./store";
import { download } from "./files";
import { encode, hash } from "./bytes";
import { openPdf } from "./pdf";
import { Viewer } from "./viewer";
import { counselLetter } from "./claims-letter";
import {
  initialClaims,
  newClaim,
  newEnquiry,
  claimsSchema,
  claimsTarget,
  validateClaims,
  limited,
  requestStatus,
  enquiryLetterIssue,
  totalProvision,
  cents,
  claimFields,
  treatments,
  sources,
  routes,
  outcomes,
  disagreements,
  results,
  hasResponse,
  type Claim,
  type Enquiry,
  type Claims,
} from "./claims";

const tabs = [
  "Identification",
  "Claims",
  "Legal enquiries",
  "Conclusion",
] as const;
type Draft = { base: Claims; parents: string[] };
const short = (s: string) => s.slice(0, 8);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function documentOf(e?: Event) {
  return e?.payload.kind === "doc" && e.payload.value.claimPages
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
function Summary({ p }: { p: Claims }) {
  const pending = p.requests.filter((r) => r.outcome === "Pending");
  const late = pending.filter((r) => requestStatus(r, today()) === "Overdue");
  return (
    <>
      <div className="qSteps">
        <div>
          <Briefcase />
          <small>Claims</small>
          <strong>{p.matters.length}</strong>
        </div>
        <div>
          <Landmark />
          <small>Provisions · AUD</small>
          <strong>{money(totalProvision(p))}</strong>
        </div>
        <div>
          <CalendarClock />
          <small>Pending enquiries</small>
          <strong>
            {pending.length} · {late.length} overdue
          </strong>
        </div>
      </div>
      {limited(p) && (
        <p className="conflict">
          Insufficient evidence · Assess the scope limitation and its effect on
          the opinion.
        </p>
      )}
    </>
  );
}
function Details({
  p,
  events,
  revision,
}: {
  p: Claims;
  events: Event[];
  revision: string;
}) {
  const [error, fail] = useState(""),
    [preview, show] = useState("");
  const entity = events.find((e) => e.payload.kind === "eng")?.payload;
  const paper = events.find((e) => e.id === p.paper)?.payload;
  async function exportLetter(r: Enquiry) {
    try {
      fail("");
      if (entity?.kind !== "eng") throw Error("Missing entity.");
      await download(
        "Legal-enquiry-" + short(r.id) + ".docx",
        await counselLetter(p, r, entity.name, revision),
      );
    } catch (e) {
      fail(message(e));
    }
  }
  function notes(k: keyof typeof claimFields) {
    return (
      p[k] && (
        <p key={k}>
          <small>{claimFields[k]}</small>
          {p[k]}
        </p>
      )
    );
  }
  return (
    <>
      <Summary p={p} />
      <h3>Claims and provisions</h3>
      {!p.matters.length && <p>No individual matters recorded.</p>}
      {p.matters.map((m) => (
        <details className="group" key={m.id}>
          <summary>
            {m.title || "Untitled matter"} · {m.treatment}{" "}
            {m.provision && money(cents(m.provision))}
          </summary>
          <p>
            {m.source} ·{" "}
            {m.risk
              ? "Risk of material misstatement"
              : "No material risk flagged"}{" "}
            · Claimed {m.exposure ? money(cents(m.exposure)) : "not quantified"}
          </p>
          <p>
            <small>Management’s evaluation</small>
            {m.management}
          </p>
          <p>
            <small>Audit assessment</small>
            {m.assessment}
          </p>
          <p>
            <small>Disclosure and evidence</small>
            {m.disclosure}
          </p>
        </details>
      ))}
      {!!p.requests.length && <h3>Legal enquiries</h3>}
      {error && <p role="alert">{error}</p>}
      {p.requests.map((r) => {
        const doc = events.find((e) => e.id === r.doc);
        return (
          <section className="group" key={r.id}>
            <div className="heading">
              <h3>{r.counsel || "Counsel pending"}</h3>
              <b>{requestStatus(r, today())}</b>
            </div>
            <p>
              {r.route} ·{" "}
              {r.items.length
                ? r.items
                    .map((id) => p.matters.find((m) => m.id === id)?.title)
                    .join(", ")
                : "General enquiry"}
            </p>
            <p>
              Sent {r.sent ?? "—"} · Due {r.due ?? "—"} · Received{" "}
              {r.received ?? "—"}
            </p>
            <div className="qActions">
              {!enquiryLetterIssue(p, r) && (
                <button onClick={() => exportLetter(r)}>
                  <Download />
                  Download Word enquiry
                </button>
              )}
              {doc && (
                <button onClick={() => show(preview === r.id ? "" : r.id)}>
                  {preview === r.id
                    ? "Close response"
                    : "View " + documentOf(doc)?.name + " · page " + r.page}
                </button>
              )}
            </div>
            {doc && preview === r.id && <Preview source={doc} page={r.page} />}
            <details>
              <summary>Dispatch and assessment · {r.result}</summary>
              <p>
                <small>Counsel address</small>
                {r.address}
              </p>
              {notes("replyTo")}
              <p>
                <small>Authorisation and dispatch or barrier</small>
                {r.dispatch}
              </p>
              {hasResponse(r) && (
                <p>
                  As at {r.asAt ?? "—"} · {r.disagreement}
                  <br />
                  {r.discussion}
                </p>
              )}
              <p>
                <small>Reliability and findings</small>
                {r.assessment}
              </p>
              <p>
                <small>Follow-up and alternatives</small>
                {r.alternatives}
              </p>
            </details>
          </section>
        );
      })}
      <section className="group">
        <h3>Identification and conclusion</h3>
        <p>
          Period end {p.periodEnd ?? "—"} · Proposed report{" "}
          {p.reportDate ?? "—"}
        </p>
        {notes("enquiries")}
        {notes("minutes")}
        {notes("expenses")}
        <p>
          Other material claims indicated · {p.otherRisk ? "Yes" : "No"}
          <br />
          In-house counsel primarily responsible and best placed ·{" "}
          {p.inHouse ? "Yes" : "No"}
        </p>
        {notes("strategy")}
        <p>Final enquiry · {p.updateDate ?? "—"}</p>
        {notes("update")}
        {notes("request")}
        {p.letter && <p>ASA 502 letter · {short(p.letter)}</p>}
        {p.paper && (
          <p>
            Workpaper · {paper?.kind === "paper" && paper.title} ·{" "}
            {short(p.paper)}
          </p>
        )}
        {notes("conclusion")}
        {notes("resolution")}
      </section>
    </>
  );
}
function ClaimForm({
  m,
  patch,
}: {
  m: Claim;
  patch: (v: Partial<Claim>) => void;
}) {
  return (
    <section className="group">
      <label>
        Matter title for counsel
        <input
          name="title"
          value={m.title}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      <Choice
        name="source"
        label="Identified by"
        values={sources}
        value={m.source}
        onChange={(source) => patch({ source })}
      />
      <label className="check">
        <input
          name="risk"
          type="checkbox"
          checked={m.risk}
          onChange={(e) => patch({ risk: e.target.checked })}
        />
        Risk of material misstatement
      </label>
      <label>
        Management’s evaluation for counsel, including status, outcome and
        estimated cost
        <textarea
          name="management"
          value={m.management}
          onChange={(e) => patch({ management: e.target.value })}
        />
      </label>
      <label>
        Amount claimed · AUD, leave blank if unknown
        <input
          inputMode="decimal"
          name="exposure"
          value={m.exposure}
          onChange={(e) => patch({ exposure: e.target.value })}
        />
      </label>
      <Choice
        name="treatment"
        label="Financial report treatment"
        values={treatments}
        value={m.treatment}
        onChange={(treatment) =>
          patch({
            treatment,
            provision: treatment === "Provision" ? m.provision : "",
          })
        }
      />
      {m.treatment === "Provision" && (
        <label>
          Recognised provision · AUD
          <input
            inputMode="decimal"
            name="provision"
            value={m.provision}
            onChange={(e) => patch({ provision: e.target.value })}
          />
        </label>
      )}
      <label>
        Audit evaluation of likelihood, measurement and financial effect
        <textarea
          name="assessment"
          value={m.assessment}
          onChange={(e) => patch({ assessment: e.target.value })}
        />
      </label>
      <label>
        Disclosure, note reference, supporting evidence or reasons for omission
        <textarea
          name="disclosure"
          value={m.disclosure}
          onChange={(e) => patch({ disclosure: e.target.value })}
        />
      </label>
    </section>
  );
}
function RequestForm({
  p,
  r,
  patch,
  documents,
  upload,
}: {
  p: Claims;
  r: Enquiry;
  patch: (v: Partial<Enquiry>) => void;
  documents: Event[];
  upload: (f: File) => void;
}) {
  const [preview, show] = useState(false);
  const doc = documents.find((v) => v.id === r.doc);
  function date(k: "due" | "sent" | "asAt" | "received", label: string) {
    return (
      <label>
        {label}
        <input
          name={k}
          type="date"
          value={r[k] ?? ""}
          onChange={(e) => patch({ [k]: e.target.value || null })}
        />
      </label>
    );
  }
  function area(
    k: "address" | "dispatch" | "assessment" | "alternatives" | "discussion",
    label: string,
  ) {
    return (
      <label>
        {label}
        <textarea
          name={k}
          value={r[k]}
          onChange={(e) => patch({ [k]: e.target.value })}
        />
      </label>
    );
  }
  const problem = enquiryLetterIssue(p, r);
  return (
    <>
      <section className="group">
        <h3>Letter details</h3>
        <p>
          Management prepares the letter. The auditor controls dispatch and
          receives the reply directly. Select only matters this counsel can
          address.
        </p>
        <Choice
          name="route"
          label="Counsel"
          values={routes}
          value={r.route}
          onChange={(route) => patch({ route })}
        />
        <label>
          Name of counsel or reason unavailable
          <input
            name="counsel"
            value={r.counsel}
            onChange={(e) => patch({ counsel: e.target.value })}
          />
        </label>
        {area("address", "Address for the enquiry")}
        <p>
          {r.items.length
            ? "Selected matters"
            : "General enquiry · no individual matters listed"}
        </p>
        {p.matters.map((m, i) => (
          <label className="check" key={m.id}>
            <input
              name={"include" + i}
              type="checkbox"
              checked={r.items.includes(m.id)}
              onChange={(e) =>
                patch({
                  items: e.target.checked
                    ? [...r.items, m.id]
                    : r.items.filter((v) => v !== m.id),
                })
              }
            />
            {m.title || "Claim " + (i + 1)}
          </label>
        ))}
        <div className="lawPair">
          {date("sent", "Sent by auditor")}
          {date("due", "Reply due")}
        </div>
        <p>
          {problem || "Save a draft to download the editable Word enquiry."}
        </p>
        {area(
          "dispatch",
          "Management preparation, authority and auditor dispatch, or reason unavailable",
        )}
      </section>
      <section className="group">
        <h3>Counsel response</h3>
        <Choice
          name="outcome"
          label="Response or barrier"
          values={outcomes}
          value={r.outcome}
          onChange={(outcome) => {
            const next = { ...r, outcome };
            patch(
              hasResponse(next)
                ? { outcome }
                : {
                    outcome,
                    received: null,
                    asAt: null,
                    doc: null,
                    page: 1,
                    disagreement: disagreements[0],
                    discussion: "",
                  },
            );
          }}
        />
        {hasResponse(r) && (
          <>
            <div className="lawPair">
              {date("asAt", "Response covers through")}
              {date("received", "Received")}
            </div>
            <label>
              Attach synthetic response PDF
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) upload(file);
                  e.target.value = "";
                }}
              />
            </label>
            {!!documents.length && (
              <label>
                Response document
                <select
                  name="doc"
                  value={r.doc ?? ""}
                  onChange={(e) =>
                    patch({ doc: e.target.value || null, page: 1 })
                  }
                >
                  <option value="">Select PDF</option>
                  {documents.map((d) => (
                    <option value={d.id} key={d.id}>
                      {documentOf(d)?.name} · {short(d.id)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {doc && (
              <>
                <label>
                  Evidence page
                  <input
                    type="number"
                    name="page"
                    min={1}
                    max={documentOf(doc)?.claimPages}
                    value={r.page}
                    onChange={(e) => patch({ page: Number(e.target.value) })}
                  />
                </label>
                <button onClick={() => show(!preview)}>
                  {preview ? "Close response" : "Inspect page"}
                </button>
                {preview &&
                  r.page >= 1 &&
                  r.page <= (documentOf(doc)?.claimPages ?? 0) && (
                    <Preview source={doc} page={r.page} />
                  )}
              </>
            )}
            <Choice
              name="disagreement"
              label="Comparison to management’s evaluation"
              values={disagreements}
              value={r.disagreement}
              onChange={(disagreement) => patch({ disagreement })}
            />
            {area(
              "discussion",
              "Differences by matter, discussions sought or management acceptance",
            )}
          </>
        )}
        {area(
          "assessment",
          "Direct receipt, reliability, coverage and findings by matter",
        )}
        {area(
          "alternatives",
          "Follow-up, alternative procedures and their results",
        )}
        <Choice
          name="result"
          label="Evidence for this scope after all procedures, including alternatives"
          values={results}
          value={r.result}
          onChange={(result) => patch({ result })}
        />
      </section>
    </>
  );
}
function Editor({
  desk,
  base,
  parents,
  stop,
}: { desk: Desk; stop: () => void } & Draft) {
  const { events, actor } = desk,
    eng = events[0].eng;
  const [p, set] = useState({ ...base, resolution: "" }),
    [tab, choose] = useState<(typeof tabs)[number]>("Identification"),
    [index, select] = useState(0),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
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
  const r = a.representations;
  const letter = r.record?.clauses
    .slice(3)
    .some((c) => c.reference === "ASA 502")
    ? r.id
    : undefined;
  const versions = a.claims.versions;
  const changed =
    versions.length !== parents.length ||
    versions.some((v) => !parents.includes(v.id));
  const m = p.matters[index];
  const [number, pick] = useState(0),
    [pending, attach] = useState<Event[]>([]);
  const r0 = p.requests[number],
    documents = [...events, ...pending].filter((v) => documentOf(v));
  function patch(part: Partial<Enquiry>) {
    change({
      requests: p.requests.map((v, i) =>
        i === number ? { ...v, ...part } : v,
      ),
    });
  }
  async function upload(file: File) {
    wait(true);
    fail("");
    try {
      if (file.size > 20000000) throw Error("Use a PDF up to 20 MB.");
      const raw = new Uint8Array(await file.arrayBuffer()),
        digest = await hash(raw);
      const existing = documents.find((v) => documentOf(v)?.hash === digest);
      if (existing) {
        patch({ doc: existing.id, page: 1 });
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
            claimPages: pages,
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
      patch({ doc: doc.id, page: 1 });
    } catch (e) {
      fail(message(e));
      requestAnimationFrame(() => notice.current?.focus());
    } finally {
      wait(false);
    }
  }
  function change(patch: Partial<Claims>) {
    fail("");
    set((v) => ({ ...v, ...patch }));
  }
  function field(k: keyof typeof claimFields) {
    return (
      <label>
        {claimFields[k]}
        <textarea
          name={k}
          value={p[k]}
          onChange={(e) => change({ [k]: e.target.value })}
        />
      </label>
    );
  }
  async function submit(ready: boolean) {
    wait(true);
    fail("");
    try {
      const result = claimsSchema.safeParse({ ...p, ready });
      if (!result.success) throw Error(result.error.issues[0].message);
      const v = event(eng, result.data, claimsTarget(eng), parents, actor);
      validateClaims(v, new Map([...events, ...pending].map((e) => [e.id, e])));
      if (
        ready &&
        (!papers.some((w) => w.id === p.paper) ||
          (p.letter && p.letter !== letter))
      )
        throw Error("Select current reviewed sources in Conclusion.");
      await save([
        ...pending.filter((d) => p.requests.some((q) => q.doc === d.id)),
        v,
      ]);
      stop();
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
      requestAnimationFrame(() => notice.current?.focus());
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy}>
      <div className="switchView">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => choose(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Identification" && (
        <section className="group">
          <h3>Completeness procedures</h3>
          <div className="lawPair">
            <label>
              Period end
              <input
                type="date"
                name="periodEnd"
                value={p.periodEnd ?? ""}
                onChange={(e) => change({ periodEnd: e.target.value || null })}
              />
            </label>
            <label>
              Proposed report date
              <input
                type="date"
                name="reportDate"
                value={p.reportDate ?? ""}
                onChange={(e) => change({ reportDate: e.target.value || null })}
              />
            </label>
          </div>

          {field("enquiries")}
          {field("minutes")}
          {field("expenses")}
          <label className="check">
            <input
              name="otherRisk"
              type="checkbox"
              checked={p.otherRisk}
              onChange={(e) => change({ otherRisk: e.target.checked })}
            />
            Other material litigation or claims may exist
          </label>
          <label className="check">
            <input
              name="inHouse"
              type="checkbox"
              checked={p.inHouse}
              onChange={(e) => change({ inHouse: e.target.checked })}
            />
            In-house counsel has primary responsibility and is best placed to
            corroborate management
          </label>
          {field("strategy")}
        </section>
      )}
      {tab === "Claims" && (
        <>
          <Summary p={p} />
          <p>
            Record actual and possible matters, including discoveries outside
            management’s list. Only titles and management evaluations for
            selected claims appear in letters.
          </p>
          {m && (
            <label>
              Current claim
              <select
                name="claimIndex"
                value={index}
                onChange={(e) => select(Number(e.target.value))}
              >
                {p.matters.map((v, i) => (
                  <option key={v.id} value={i}>
                    {i + 1} · {v.title || "New claim"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="qActions">
            <button
              disabled={p.matters.length >= 100}
              onClick={() => {
                select(p.matters.length);
                change({ matters: [...p.matters, newClaim(uuid())] });
              }}
            >
              <Plus />
              Add claim
            </button>
            {m && (
              <button
                disabled={p.requests.some((v) => v.items.includes(m.id))}
                onClick={() => {
                  select(0);
                  change({ matters: p.matters.filter((v) => v.id !== m.id) });
                }}
              >
                Remove claim
              </button>
            )}
          </div>
          {m && (
            <ClaimForm
              m={m}
              patch={(part) =>
                change({
                  matters: p.matters.map((v, i) =>
                    i === index ? { ...v, ...part } : v,
                  ),
                })
              }
            />
          )}
        </>
      )}
      {tab === "Legal enquiries" && (
        <>
          <section className="group">
            <h3>Direct communication</h3>
            {field("replyTo")}
            <p>
              Use synthetic data only. Saved PDFs are shared with the engagement
              team and included in exports.
            </p>
            {r0 && (
              <label>
                Current enquiry
                <select
                  name="enquiryIndex"
                  value={number}
                  onChange={(e) => pick(Number(e.target.value))}
                >
                  {p.requests.map((v, i) => (
                    <option key={v.id} value={i}>
                      {i + 1} · {v.counsel || v.route} ·{" "}
                      {requestStatus(v, today())}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="qActions">
              <button
                disabled={p.requests.length >= 20}
                onClick={() => {
                  pick(p.requests.length);
                  change({
                    requests: [
                      ...p.requests,
                      { ...newEnquiry(uuid()), due: p.reportDate },
                    ],
                  });
                }}
              >
                <Plus />
                Add enquiry
              </button>
              {r0 && (
                <button
                  onClick={() => {
                    pick(0);
                    change({
                      requests: p.requests.filter((q) => q.id !== r0.id),
                    });
                  }}
                >
                  Remove enquiry
                </button>
              )}
            </div>
          </section>
          {r0 && (
            <RequestForm
              key={r0.id}
              p={p}
              r={r0}
              documents={documents}
              patch={patch}
              upload={upload}
            />
          )}
        </>
      )}
      {tab === "Conclusion" && (
        <>
          <Summary p={p} />
          <section className="group">
            <h3>Evidence and reporting</h3>
            <label>
              Final enquiry of management
              <input
                type="date"
                name="updateDate"
                value={p.updateDate ?? ""}
                onChange={(e) => change({ updateDate: e.target.value || null })}
              />
            </label>
            {field("update")}
            <p>
              Use the ASA 502 request in Representations or document a separate
              request and response here. Assess missing or unreliable responses.
            </p>
            <label>
              Written representations
              <select
                name="letter"
                value={p.letter ?? ""}
                onChange={(e) => change({ letter: e.target.value || null })}
              >
                <option value="">Separate request</option>
                {p.letter && p.letter !== letter && (
                  <option value={p.letter}>Reassess · {short(p.letter)}</option>
                )}
                {letter && (
                  <option value={letter}>
                    Reviewed ASA 502 request · {short(letter)}
                  </option>
                )}
              </select>
            </label>
            {p.letter === letter &&
              r.record?.clauses
                .slice(3)
                .filter((c) => c.reference === "ASA 502")
                .map((c, i) => (
                  <p key={i}>
                    {c.status} · {c.wording}
                  </p>
                ))}
            {field("request")}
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
            {field("conclusion")}
          </section>
        </>
      )}
      {parents.length > 1 && field("resolution")}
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
        <button onClick={() => submit(false)}>Save claims draft</button>
        <button onClick={stop}>Cancel</button>
      </div>
    </fieldset>
  );
}
export function ClaimsDesk(desk: Desk) {
  return (
    <AssessmentDesk
      desk={desk}
      kind="claims"
      title="Litigation and claims"
      standard="ASA 502"
      startLabel="Start claims register"
      reviseLabel="Revise claims"
      description="Identify claims, prepare legal enquiries and evaluate responses, provisions and contingent liabilities."
      initial={initialClaims}
      Editor={Editor}
      Details={Details}
    />
  );
}
