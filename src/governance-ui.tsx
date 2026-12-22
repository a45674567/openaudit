import { useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  Download,
  MessagesSquare,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { current, event, uuid, type Event } from "./core";
import { readiness } from "./audit";
import { AssessmentDesk, Choice, type Desk } from "./assessment-ui";
import { save } from "./store";
import { download } from "./files";
import { retainedPdf } from "./retained";
import { Viewer } from "./viewer";
import { communicationLetter } from "./governance-letter";
import {
  initialGovernance,
  newDeficiency,
  newCommunication,
  governanceSchema,
  governanceTarget,
  validateGovernance,
  governanceFields,
  progress,
  significant,
  finished,
  included,
  contentIssue,
  significance,
  managementRoutes,
  stages,
  audiences,
  channels,
  topics,
  feedback,
  type Governance,
  type Communication,
  type Deficiency,
} from "./governance";

const tabs = [
  "Scope",
  "Findings",
  "Deficiencies",
  "Communications",
  "Conclusion",
] as const;
type Draft = { base: Governance; parents: string[] };
const short = (s: string) => s.slice(0, 8);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function documentOf(e?: Event) {
  return e?.payload.kind === "doc" && e.payload.value.communicationPages
    ? { ...e.payload.value, id: e.target }
    : undefined;
}
function Preview({ source }: { source: Event }) {
  const doc = useMemo(() => documentOf(source), [source]);
  if (!doc) return null;
  return (
    <div className="replyPdf">
      <Viewer key={source.id} doc={doc} initialPage={1} />
    </div>
  );
}
function Summary({ p }: { p: Governance }) {
  const s = progress(p, today());
  return (
    <div className="qSteps">
      <div>
        <ShieldAlert />
        <small>Significant deficiencies</small>
        <strong>
          {s.significant} of {p.deficiencies.length}
        </strong>
      </div>
      <div>
        <MessagesSquare />
        <small>Communications pending</small>
        <strong>
          {s.pending} · {s.overdue} overdue
        </strong>
      </div>
      <div>
        <CalendarClock />
        <small>Open actions</small>
        <strong>
          {s.open} · {s.late} overdue
        </strong>
      </div>
    </div>
  );
}
function Details({
  p,
  events,
  revision,
}: {
  p: Governance;
  events: Event[];
  revision: string;
}) {
  const [error, fail] = useState(""),
    [preview, show] = useState("");
  const entity = events.find((e) => e.payload.kind === "eng")?.payload;
  const paper = events.find((e) => e.id === p.paper)?.payload;
  async function exportLetter(c: Communication) {
    try {
      fail("");
      if (entity?.kind !== "eng") throw Error("Missing entity.");
      await download(
        c.audience + "-" + short(c.id) + ".docx",
        await communicationLetter(p, c, entity.name, revision),
      );
    } catch (e) {
      fail(message(e));
    }
  }
  function notes(k: keyof typeof governanceFields) {
    return (
      p[k] && (
        <p key={k}>
          <small>{governanceFields[k]}</small>
          {p[k]}
        </p>
      )
    );
  }
  return (
    <>
      <Summary p={p} />
      <p>
        Period end {p.periodEnd ?? "—"} · Proposed report {p.reportDate ?? "—"}
      </p>
      {notes("recipients")}
      <h3>Communications</h3>
      {error && <p role="alert">{error}</p>}
      {!p.communications.length && <p>No communications recorded.</p>}
      {p.communications.map((c) => {
        const doc = events.find((e) => e.id === c.doc);
        return (
          <section className="group" key={c.id}>
            <div className="heading">
              <h3>{c.subject || "Untitled communication"}</h3>
              <b>
                {c.sent
                  ? "Delivered"
                  : c.due && c.due < today()
                    ? "Overdue"
                    : "Pending"}
              </b>
            </div>
            <p>
              {c.recipient || "Recipient pending"} · {c.audience} · {c.channel}
            </p>
            <p>
              {[...c.topics, ...included(p, c).map((d) => d.title)].join(" · ")}
            </p>
            <p>
              Due {c.due ?? "—"} · Communicated {c.sent ?? "—"}
            </p>
            <div className="qActions">
              {c.channel === "Written" && !contentIssue(p, c) && (
                <button onClick={() => exportLetter(c)}>
                  <Download />
                  Download{" "}
                  {c.audience === "Management"
                    ? "management letter"
                    : "governance letter"}
                </button>
              )}
              {doc && (
                <button onClick={() => show(preview === c.id ? "" : c.id)}>
                  {preview === c.id
                    ? "Close copy"
                    : "View " + documentOf(doc)?.name}
                </button>
              )}
            </div>
            {doc && preview === c.id && <Preview source={doc} />}
            <details>
              <summary>Message and delivery record</summary>
              <p>{c.body}</p>
              <p>
                <small>Internal record</small>
                {c.record}
              </p>
              {c.copy && <p>File reference · {c.copy}</p>}
            </details>
          </section>
        );
      })}
      <h3>Deficiencies and actions</h3>
      {!p.deficiencies.length && <p>No individual deficiencies recorded.</p>}
      {p.deficiencies.map((d) => (
        <details className="group" key={d.id}>
          <summary>
            {d.title || "New deficiency"} · {d.rating} · {d.stage}
            {!finished(d) && d.due && d.due < today() ? " · Overdue" : ""}
          </summary>
          <p>
            Identified {d.found ?? "—"} · {d.description}
          </p>
          <p>
            <small>Potential effects</small>
            {d.effect}
          </p>
          <p>
            <small>Recommendation</small>
            {d.recommendation}
          </p>
          <p>
            <small>Significance {d.group && " · " + d.group}</small>
            {d.basis}
          </p>
          <p>
            Management · {d.management}
            <br />
            {d.exception}
          </p>
          <p>
            <small>Response and follow-up</small>
            {d.response}
          </p>
          <p>
            {d.owner || "—"} · Due {d.due ?? "—"} · Closed {d.closed ?? "—"}
            <br />
            {d.verification}
          </p>
        </details>
      ))}
      <details className="group">
        <summary>Scope and significant findings</summary>
        <p>
          Listed entity · {p.listed ? "Yes" : "No"}
          <br />
          Corporations Act · {p.corporations ? "Yes" : "No"}
          <br />
          Control effectiveness opinion · {p.controlOpinion ? "Yes" : "No"}
          <br />
          Written findings required · {p.writtenFindings ? "Yes" : "No"}
        </p>
        {(Object.keys(governanceFields) as (keyof typeof governanceFields)[])
          .filter(
            (k) =>
              ![
                "recipients",
                "evaluation",
                "consequences",
                "conclusion",
                "resolution",
              ].includes(k),
          )
          .map(notes)}
      </details>
      <section className="group">
        <h3>Two-way communication · {p.exchange}</h3>
        {notes("evaluation")}
        {notes("consequences")}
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
function DeficiencyForm({
  d,
  patch,
}: {
  d: Deficiency;
  patch: (v: Partial<Deficiency>) => void;
}) {
  function input(
    k: "title" | "group" | "owner" | "found" | "due" | "closed",
    label: string,
  ) {
    const date = ["found", "due", "closed"].includes(k);
    return (
      <label>
        {label}
        <input
          name={k}
          type={date ? "date" : "text"}
          value={d[k] ?? ""}
          onChange={(e) =>
            patch({ [k]: date ? e.target.value || null : e.target.value })
          }
        />
      </label>
    );
  }
  function area(
    k:
      | "description"
      | "effect"
      | "recommendation"
      | "basis"
      | "exception"
      | "response"
      | "verification",
    label: string,
  ) {
    return (
      <label>
        {label}
        <textarea
          name={k}
          value={d[k]}
          onChange={(e) => patch({ [k]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      <section className="group">
        <h3>Control deficiency</h3>
        <p>
          Letters include the title, description, potential effects, indication
          of significance and recommendation.
        </p>
        <div className="lawPair">
          {input("title", "Title")}
          {input("found", "Identified")}
        </div>
        {area("description", "Description")}
        {area("effect", "Potential effects")}
        {area("recommendation", "Recommendation")}
      </section>
      <section className="group">
        <h3>Significance and recipients</h3>
        <Choice
          name="rating"
          label="Assessment"
          values={significance}
          value={d.rating}
          onChange={(rating) =>
            patch({
              rating,
              group: rating === "Significant in combination" ? d.group : "",
            })
          }
        />
        {d.rating === "Significant in combination" &&
          input("group", "Shared combination reference")}
        {area(
          "basis",
          "Evidence and reasoning, individually and in combination",
        )}
        {significant(d) && (
          <p>
            Communicate in writing to governance and to appropriate management
            unless direct management communication would be inappropriate.
          </p>
        )}
        <Choice
          name="management"
          label="Management communication"
          values={managementRoutes}
          value={d.management}
          onChange={(management) => patch({ management })}
        />
        {d.management !== "Communicate" &&
          area("exception", "Reason and supporting reference for exception")}
      </section>
      <section className="group">
        <h3>Remediation</h3>
        {area("response", "Management response or follow-up plan")}
        <div className="lawPair">
          {input("owner", "Action owner")}
          {input("due", "Action due")}
        </div>
        <Choice
          name="stage"
          label="Status"
          values={stages}
          value={d.stage}
          onChange={(stage) =>
            patch({
              stage,
              closed: finished({ ...d, stage }) ? d.closed : null,
            })
          }
        />
        {finished(d) && input("closed", "Closure date")}
        {area(
          "verification",
          "Retesting evidence, results or authorised acceptance",
        )}
      </section>
    </>
  );
}
function CommunicationForm({
  p,
  c,
  patch,
  documents,
  upload,
}: {
  p: Governance;
  c: Communication;
  patch: (v: Partial<Communication>) => void;
  documents: Event[];
  upload: (f: File) => void;
}) {
  const [preview, show] = useState(false);
  const doc = documents.find((v) => v.id === c.doc);
  const problem = contentIssue(p, c);
  const [reset, confirmReset] = useState(false);
  function switchAudience(audience: Communication["audience"]) {
    confirmReset(false);
    patch({
      ...newCommunication(c.id),
      audience,
      due: c.due,
      channel: c.channel,
    });
  }
  function date(k: "due" | "sent", label: string) {
    return (
      <label>
        {label}
        <input
          name={"communication" + k}
          type="date"
          value={c[k] ?? ""}
          onChange={(e) => patch({ [k]: e.target.value || null })}
        />
      </label>
    );
  }
  return (
    <>
      <section className="group">
        <h3>Recipient and content</h3>
        <div className="lawPair">
          <Choice
            name="audience"
            label="Audience"
            values={audiences}
            value={c.audience}
            onChange={(audience) =>
              c.body ||
              c.subject ||
              c.recipient ||
              c.doc ||
              c.sent ||
              c.record ||
              c.copy ||
              c.items.length ||
              c.topics.length
                ? confirmReset(true)
                : switchAudience(audience)
            }
          />
          <Choice
            name="channel"
            label="Form"
            values={channels}
            value={c.channel}
            onChange={(channel) => patch({ channel, doc: null, copy: "" })}
          />
        </div>
        {reset && (
          <div role="alert">
            <p>
              Changing audience clears the message, selections and delivery
              details. Add a separate communication to keep both.
            </p>
            <div className="qActions">
              <button
                onClick={() =>
                  switchAudience(
                    c.audience === "Management" ? "Governance" : "Management",
                  )
                }
              >
                Clear and switch
              </button>
              <button onClick={() => confirmReset(false)}>
                Keep current audience
              </button>
            </div>
          </div>
        )}
        <label>
          Recipient and role
          <input
            name="recipient"
            value={c.recipient}
            onChange={(e) => patch({ recipient: e.target.value })}
          />
        </label>
        <label>
          Subject
          <input
            name="subject"
            value={c.subject}
            onChange={(e) => patch({ subject: e.target.value })}
          />
        </label>
        {c.audience === "Governance" && (
          <>
            <p>
              Each selected topic includes the corresponding text from Scope and
              Findings.
            </p>
            {topics.map((t, i) => (
              <label className="check" key={t}>
                <input
                  name={"topic" + i}
                  type="checkbox"
                  checked={c.topics.includes(t)}
                  onChange={(e) =>
                    patch({
                      topics: e.target.checked
                        ? [...c.topics, t]
                        : c.topics.filter((v) => v !== t),
                    })
                  }
                />
                {t}
              </label>
            ))}
          </>
        )}
        {!!p.deficiencies.length && <h4>Deficiencies to include</h4>}
        {p.deficiencies.map((d, i) => {
          const selected = c.items.includes(d.id),
            excluded =
              c.audience === "Management" && d.management !== "Communicate";
          return (
            <label className="check" key={d.id}>
              <input
                name={"include" + i}
                type="checkbox"
                checked={selected}
                disabled={excluded && !selected}
                onChange={(e) =>
                  patch({
                    items: e.target.checked
                      ? [...c.items, d.id]
                      : c.items.filter((v) => v !== d.id),
                  })
                }
              />
              {d.title || "Deficiency " + (i + 1)}
              {excluded ? " · Excluded" : ""}
            </label>
          );
        })}
        <label>
          Additional message for this recipient
          <textarea
            name="body"
            value={c.body}
            onChange={(e) => patch({ body: e.target.value })}
          />
        </label>
        <p>
          {problem ||
            (c.channel === "Written"
              ? "Save a draft to download the editable Word letter."
              : "Document what was discussed, when and with whom.")}
        </p>
      </section>
      <section className="group">
        <h3>Communication record</h3>
        <div className="lawPair">
          {date("due", "Planned date")}
          {date("sent", "Communicated on")}
        </div>
        <label>
          Delivery evidence, matters discussed, participants and timeliness
          <textarea
            name="record"
            value={c.record}
            onChange={(e) => patch({ record: e.target.value })}
          />
        </label>
        {c.channel === "Written" && (
          <>
            <p>
              Retain the actual written communication. Attach a synthetic PDF or
              reference its location in the audit file.
            </p>
            <label>
              Copy reference
              <input
                name="copy"
                value={c.copy}
                onChange={(e) => patch({ copy: e.target.value })}
              />
            </label>
            <label>
              Attach retained copy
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
                Retained PDF
                <select
                  name="doc"
                  value={c.doc ?? ""}
                  onChange={(e) => patch({ doc: e.target.value || null })}
                >
                  <option value="">No PDF attached</option>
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
                <button onClick={() => show(!preview)}>
                  {preview ? "Close copy" : "Inspect copy"}
                </button>
                {preview && <Preview source={doc} />}
              </>
            )}
          </>
        )}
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
    [tab, choose] = useState<(typeof tabs)[number]>("Scope"),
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
  const versions = a.governance.versions;
  const changed =
    versions.length !== parents.length ||
    versions.some((v) => !parents.includes(v.id));
  const m = p.deficiencies[index];
  const [number, pick] = useState(0),
    [pending, attach] = useState<Event[]>([]);
  const r0 = p.communications[number],
    documents = [...events, ...pending].filter((v) => documentOf(v));
  function patch(part: Partial<Communication>) {
    change({
      communications: p.communications.map((v, i) =>
        i === number ? { ...v, ...part } : v,
      ),
    });
  }
  async function upload(file: File) {
    wait(true);
    fail("");
    try {
      const doc = await retainedPdf(
        file,
        eng,
        actor,
        documents,
        "communicationPages",
      );
      if (!documents.includes(doc)) attach([...pending, doc]);
      patch({ doc: doc.id });
    } catch (e) {
      fail(message(e));
      requestAnimationFrame(() => notice.current?.focus());
    } finally {
      wait(false);
    }
  }
  function change(patch: Partial<Governance>) {
    fail("");
    set((v) => ({ ...v, ...patch }));
  }
  function field(k: keyof typeof governanceFields) {
    return (
      <label>
        {governanceFields[k]}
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
      const result = governanceSchema.safeParse({ ...p, ready });
      if (!result.success) throw Error(result.error.issues[0].message);
      const v = event(eng, result.data, governanceTarget(eng), parents, actor);
      validateGovernance(
        v,
        new Map([...events, ...pending].map((e) => [e.id, e])),
      );
      if (ready && !papers.some((w) => w.id === p.paper))
        throw Error("Select current reviewed sources in Conclusion.");
      await save([
        ...pending.filter((d) => p.communications.some((q) => q.doc === d.id)),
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
      {tab === "Scope" && (
        <section className="group">
          <h3>Communication plan</h3>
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

          {field("recipients")}
          <p>
            Identify the appropriate governance body. If communicating to a
            subgroup, consider whether to inform the full body. Assess any
            overlap with management.
          </p>
          {(
            [
              "listed",
              "corporations",
              "controlOpinion",
              "writtenFindings",
            ] as const
          ).map((key, i) => (
            <label className="check" key={key}>
              <input
                name={key}
                type="checkbox"
                checked={p[key]}
                onChange={(e) => change({ [key]: e.target.checked })}
              />
              {
                [
                  "Listed entity",
                  "Audit under the Corporations Act 2001",
                  "Also responsible for an opinion on internal control effectiveness",
                  "Oral communication of significant findings would be inadequate",
                ][i]
              }
            </label>
          ))}
        </section>
      )}
      {tab === "Scope" && (
        <section className="group">
          <h3>Planning and independence</h3>
          <p>
            Use wording suitable for governance. Selected topics appear in the
            letter.
          </p>
          {field("process")}
          {field("scope")}
          {field("ethics")}
          {field("independence")}
          {p.listed && field("fees")}
          {p.corporations && field("declaration")}
        </section>
      )}
      {tab === "Findings" && (
        <>
          <section className="group">
            <h3>Significant findings</h3>
            <p>
              Describe matters for governance, including significant
              representations requested. Explain inapplicable areas.
            </p>
            {field("practices")}
            {field("difficulties")}
            {field("findings")}
          </section>
          <section className="group">
            <h3>Control assessment</h3>
            {field("controls")}
          </section>
        </>
      )}
      {tab === "Deficiencies" && (
        <>
          <Summary p={p} />
          {m && (
            <label>
              Current deficiency
              <select
                name="deficiencyIndex"
                value={index}
                onChange={(e) => select(Number(e.target.value))}
              >
                {p.deficiencies.map((v, i) => (
                  <option key={v.id} value={i}>
                    {i + 1} · {v.title || "New deficiency"} · {v.stage}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="qActions">
            <button
              disabled={p.deficiencies.length >= 100}
              onClick={() => {
                select(p.deficiencies.length);
                change({
                  deficiencies: [...p.deficiencies, newDeficiency(uuid())],
                });
              }}
            >
              <Plus />
              Add deficiency
            </button>
            {m && (
              <button
                disabled={p.communications.some((v) => v.items.includes(m.id))}
                onClick={() => {
                  select(0);
                  change({
                    deficiencies: p.deficiencies.filter((v) => v.id !== m.id),
                  });
                }}
              >
                Remove deficiency
              </button>
            )}
          </div>
          {m && (
            <DeficiencyForm
              d={m}
              patch={(part) =>
                change({
                  deficiencies: p.deficiencies.map((v, i) =>
                    i === index ? { ...v, ...part } : v,
                  ),
                })
              }
            />
          )}
        </>
      )}
      {tab === "Communications" && (
        <>
          <section className="group">
            <h3>Delivery log</h3>
            <p>
              Use separate entries for governance and management. Record
              planning, independence in writing and significant findings with
              governance. Retain the actual communications separately from
              generated drafts.
            </p>
            {r0 && (
              <label>
                Current communication
                <select
                  name="communicationIndex"
                  value={number}
                  onChange={(e) => pick(Number(e.target.value))}
                >
                  {p.communications.map((v, i) => (
                    <option key={v.id} value={i}>
                      {i + 1} · {v.audience} · {v.subject || "Untitled"} ·{" "}
                      {v.sent || "Pending"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="qActions">
              <button
                disabled={p.communications.length >= 100}
                onClick={() => {
                  pick(p.communications.length);
                  change({
                    communications: [
                      ...p.communications,
                      { ...newCommunication(uuid()), due: p.reportDate },
                    ],
                  });
                }}
              >
                <Plus />
                Add communication
              </button>
              {r0 && (
                <button
                  onClick={() => {
                    pick(0);
                    change({
                      communications: p.communications.filter(
                        (q) => q.id !== r0.id,
                      ),
                    });
                  }}
                >
                  Remove communication
                </button>
              )}
            </div>
          </section>
          {r0 && (
            <CommunicationForm
              key={r0.id}
              p={p}
              c={r0}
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
            <h3>Two-way communication</h3>
            <Choice
              name="exchange"
              label="Adequacy for the audit"
              values={feedback}
              value={p.exchange}
              onChange={(exchange) => change({ exchange })}
            />
            {field("evaluation")}
            {field("consequences")}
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
        <button onClick={() => submit(false)}>Save governance draft</button>
        <button onClick={stop}>Cancel</button>
      </div>
    </fieldset>
  );
}
export function GovernanceDesk(desk: Desk) {
  return (
    <AssessmentDesk
      desk={desk}
      kind="governance"
      title="Governance"
      standard="ASA 260 / 265"
      startLabel="Start governance register"
      reviseLabel="Revise governance"
      description="Plan two-way communication, document significant findings and follow control deficiencies through remediation."
      initial={initialGovernance}
      Editor={Editor}
      Details={Details}
    />
  );
}
