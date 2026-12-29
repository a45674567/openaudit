import { ContractList, ContractReview } from "./contract-ui";
import { useMemo, useRef, useState } from "react";
import { Scale, Search, CalendarClock, Plus } from "lucide-react";
import { current, event, uuid, type Event } from "./core";
import { readiness } from "./audit";
import { AssessmentDesk, Choice, type Desk } from "./assessment-ui";

import { save } from "./store";
import {
  categories,
  stages,
  effects,
  channels,
  externalActions,
  escalationPaths,
  sendsReport,
  initialLaws,
  newMatter,
  matterIssue,
  lawFields,
  matterFields,
  lawsSchema,
  lawsTarget,
  validateLaws,
  type Laws,
  type Matter,
  type Obligation,
} from "./laws";

type Draft = { base: Laws; parents: string[] };
const tabs = [
  "Framework",
  "Obligations",
  "Investigations",
  "Document review",
  "Conclusion",
] as const;
const short = (s: string) => s.slice(0, 8);
function Summary({ p }: { p: Laws }) {
  const open = p.matters.filter((m) => matterIssue(m, p.reportDate));
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  const late = open.filter((m) => m.due && m.due < today);
  return (
    <>
      <div className="qSteps">
        <div>
          <Scale />
          <small>Obligations</small>
          <strong>{p.obligations.length}</strong>
        </div>
        <div>
          <Search />
          <small>Investigations</small>
          <strong>{p.matters.length}</strong>
        </div>
        <div>
          <CalendarClock />
          <small>Incomplete</small>
          <strong>
            {open.length} · {late.length} overdue
          </strong>
        </div>
      </div>
      {p.matters.some((m) => m.intentional && m.governance === "Undecided") && (
        <p className="conflict">
          Intentional and material conduct · Review communication restrictions
          and notify governance as soon as practicable where permitted.
        </p>
      )}
      {p.matters.some((m) => m.effect === effects[3]) && (
        <p className="conflict">
          Material effect inadequately reflected · Assess a qualified or adverse
          opinion.
        </p>
      )}
      {p.matters.some((m) => m.effect === effects[4]) && (
        <p className="conflict">
          Imposed evidence limitation · Assess a qualified opinion or
          disclaimer.
        </p>
      )}
    </>
  );
}
function Details({ p, events }: { p: Laws; events: Event[] }) {
  const paper = events.find((e) => e.id === p.paper)?.payload;
  function notes(k: keyof typeof lawFields) {
    return (
      p[k] && (
        <p key={k}>
          <small>{lawFields[k]}</small>
          {p[k]}
        </p>
      )
    );
  }
  return (
    <>
      <Summary p={p} />
      <ContractList list={p.contracts} events={events} />
      <section className="group">
        <h3>{p.framework || "Framework pending"}</h3>
        <p>
          Period end {p.periodEnd ?? "pending"} · Proposed report{" "}
          {p.reportDate ?? "pending"}
        </p>
        {notes("controls")}
        {notes("enquiries")}
        {notes("correspondence")}
      </section>
      {!!p.obligations.length && <h3>Obligations</h3>}
      {p.obligations.map((o) => (
        <details className="group" key={o.id}>
          <summary>
            {o.law || "Unnamed obligation"} · {o.category}
          </summary>
          <p>
            <small>Exposure</small>
            {o.exposure}
          </p>
          <p>
            <small>Procedures and evidence</small>
            {o.testing}
          </p>
        </details>
      ))}
      {!!p.matters.length && <h3>Investigations</h3>}
      {p.matters.map((m, i) => (
        <details className="group" key={i}>
          <summary>
            {p.obligations.find((o) => o.id === m.obligation)?.law ||
              "Matter " + (i + 1)}{" "}
            · {m.stage} · {m.effect}
          </summary>
          <p>
            Found {m.found ?? "—"} · {m.owner} · Follow-up {m.due ?? "—"}
          </p>
          {m.intentional && <p>Believed intentional and material</p>}
          <p>
            Governance · {m.governance} {m.communicated}
            <br />
            Escalation · {m.escalation}
            <br />
            External · {m.external} {m.reported}
          </p>
          {Object.entries(matterFields).map(([k, v]) => (
            <p key={k}>
              <small>{v}</small>
              {m[k as keyof typeof matterFields]}
            </p>
          ))}
        </details>
      ))}
      <section className="group">
        <h3>Evaluation</h3>
        {notes("request")}
        {p.letter && <p>ASA 250 letter · {short(p.letter)}</p>}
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
function Investigation({
  m,
  update,
  obligations,
}: {
  m: Matter;
  update: (v: Partial<Matter>) => void;
  obligations: Obligation[];
}) {
  const field = (k: keyof typeof matterFields) => (
    <label>
      {matterFields[k]}
      <textarea
        name={k}
        value={m[k]}
        onChange={(e) => update({ [k]: e.target.value })}
      />
    </label>
  );
  const date = (
    k: "found" | "due" | "communicated" | "reported",
    label: string,
  ) => (
    <label>
      {label}
      <input
        name={k}
        type="date"
        value={m[k] ?? ""}
        onChange={(e) => update({ [k]: e.target.value || null })}
      />
    </label>
  );
  return (
    <>
      <section className="group">
        <h3>Investigation</h3>
        <label>
          Applicable obligation
          <select
            name="obligation"
            value={m.obligation ?? ""}
            onChange={(e) => update({ obligation: e.target.value || null })}
          >
            <option value="">Choose an obligation</option>
            {obligations.map((o, i) => (
              <option key={o.id} value={o.id}>
                {o.law || "Obligation " + (i + 1)}
              </option>
            ))}
          </select>
        </label>
        {field("facts")}
        <div className="lawPair">
          {date("found", "Discovered")}
          {date("due", "Follow-up due")}
        </div>
        <label>
          Responsible auditor
          <input
            name="owner"
            value={m.owner}
            onChange={(e) => update({ owner: e.target.value })}
          />
        </label>
        {field("procedures")}
        <Choice
          name="stage"
          label="Finding"
          values={stages}
          value={m.stage}
          onChange={(stage) => update({ stage })}
        />
        <Choice
          name="effect"
          label="Financial reporting effect"
          values={effects}
          value={m.effect}
          onChange={(effect) => update({ effect })}
        />
        {field("impact")}
      </section>
      <section className="group">
        <h3>Communication and escalation</h3>
        <p>
          Check restrictions before discussing a matter. Keep privileged
          material outside the engagement file.
        </p>
        {field("discussion")}
        <label className="check">
          <input
            type="checkbox"
            name="intentional"
            checked={m.intentional}
            onChange={(e) => update({ intentional: e.target.checked })}
          />
          Believed intentional and material
        </label>
        {m.intentional && (
          <p>
            Communicate as soon as practicable where permitted. Explain timing
            and any restriction.
          </p>
        )}
        <Choice
          name="governance"
          label="Those charged with governance"
          values={channels}
          value={m.governance}
          onChange={(governance) =>
            update({
              governance,
              communicated: governance === channels[1] ? m.communicated : null,
            })
          }
        />
        {m.governance === channels[1] &&
          date("communicated", "Governance communication date")}
        {field("record")}
        <Choice
          name="escalation"
          label="Suspected management or governance involvement"
          values={escalationPaths}
          value={m.escalation}
          onChange={(escalation) => update({ escalation })}
        />
        <p>
          If management or governance may be involved, consider the next higher
          authority. Assess legal advice if there is no clear recipient,
          inaction is likely or information on a potentially material matter is
          insufficient.
        </p>
        {field("advice")}
      </section>
      <section className="group">
        <h3>External reporting</h3>
        <Choice
          name="external"
          label="Reporting outside the entity"
          values={externalActions}
          value={m.external}
          onChange={(external) =>
            update({
              external,
              reported: sendsReport({ ...m, external }) ? m.reported : null,
            })
          }
        />
        {sendsReport(m) && date("reported", "Date reported to authority")}
        {field("decision")}
        {field("implications")}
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
  const [pending, attach] = useState<Event[]>([]);
  const [p, set] = useState({ ...base, resolution: "" }),
    [tab, choose] = useState<(typeof tabs)[number]>("Framework"),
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
    .some((c) => c.reference === "ASA 250")
    ? r.id
    : undefined;
  const versions = a.laws.versions;
  const changed =
    versions.length !== parents.length ||
    versions.some((v) => !parents.includes(v.id));
  const m = p.matters[index];
  function change(patch: Partial<Laws>) {
    fail("");
    set((v) => ({ ...v, ...patch }));
  }
  function field(k: keyof typeof lawFields) {
    return (
      <label>
        {lawFields[k]}
        <textarea
          name={k}
          value={p[k]}
          onChange={(e) => change({ [k]: e.target.value })}
        />
      </label>
    );
  }
  function amend(i: number, patch: Partial<Obligation>) {
    change({
      obligations: p.obligations.map((o, j) =>
        i === j ? { ...o, ...patch } : o,
      ),
    });
  }
  async function submit(ready: boolean) {
    wait(true);
    fail("");
    try {
      const result = lawsSchema.safeParse({ ...p, ready });
      if (!result.success) throw Error(result.error.issues[0].message);
      const v = event(eng, result.data, lawsTarget(eng), parents, actor);
      validateLaws(v, new Map([...events, ...pending].map((e) => [e.id, e])));
      if (
        ready &&
        (!papers.some((w) => w.id === p.paper) ||
          (p.letter && p.letter !== letter))
      )
        throw Error("Select current reviewed sources in Conclusion.");
      await save([
        ...pending.filter((d) => p.contracts?.some((c) => c.doc === d.id)),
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
      {tab === "Framework" && (
        <section className="group">
          <h3>Legal and regulatory environment</h3>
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
          {field("framework")}
          {field("controls")}
          {field("enquiries")}
          {field("correspondence")}
        </section>
      )}
      {tab === "Obligations" && (
        <>
          <p>
            Test provisions directly affecting material amounts or disclosures.
            For other relevant laws, document enquiries and inspection of
            correspondence. Stay alert for indications from other procedures.
          </p>
          {p.obligations.map((o, i) => (
            <section className="group" key={o.id}>
              <h3>Obligation {i + 1}</h3>
              <label>
                Law, regulation or provision
                <input
                  name={"law" + i}
                  value={o.law}
                  onChange={(e) => amend(i, { law: e.target.value })}
                />
              </label>
              <Choice
                name={"category" + i}
                label="Category"
                values={categories}
                value={o.category}
                onChange={(category) => amend(i, { category })}
              />
              <label>
                Possible effects on the entity and financial report
                <textarea
                  name={"exposure" + i}
                  value={o.exposure}
                  onChange={(e) => amend(i, { exposure: e.target.value })}
                />
              </label>
              <label>
                {o.category === categories[0]
                  ? "Tests of compliance, findings and evidence"
                  : "Enquiries, correspondence, findings and evidence"}
                <textarea
                  name={"testing" + i}
                  value={o.testing}
                  onChange={(e) => amend(i, { testing: e.target.value })}
                />
              </label>
              <button
                disabled={p.matters.some((v) => v.obligation === o.id)}
                onClick={() =>
                  change({
                    obligations: p.obligations.filter((v) => v.id !== o.id),
                  })
                }
              >
                Remove obligation
              </button>
            </section>
          ))}
          <button
            disabled={p.obligations.length >= 100}
            onClick={() =>
              change({
                obligations: [
                  ...p.obligations,
                  {
                    id: uuid(),
                    law: "",
                    category: categories[0],
                    exposure: "",
                    testing: "",
                  },
                ],
              })
            }
          >
            <Plus />
            Add obligation
          </button>
        </>
      )}
      {tab === "Investigations" && (
        <>
          <Summary p={p} />
          {!p.matters.length && (
            <p>
              Record identified or suspected non-compliance here. If none came
              to your attention, explain the outcome in Conclusion.
            </p>
          )}
          {!!p.matters.length && (
            <label>
              Current matter
              <select
                name="matterIndex"
                value={index}
                onChange={(e) => select(Number(e.target.value))}
              >
                {p.matters.map((v, i) => (
                  <option key={i} value={i}>
                    {i + 1} · {v.stage} · {v.facts.slice(0, 60)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="qActions">
            <button
              disabled={!p.obligations.length || p.matters.length >= 100}
              onClick={() => {
                select(p.matters.length);
                change({
                  matters: [...p.matters, newMatter(p.obligations[0].id)],
                });
              }}
            >
              <Plus />
              Add matter
            </button>
            {m && (
              <button
                onClick={() => {
                  change({ matters: p.matters.filter((_, i) => i !== index) });
                  select(0);
                }}
              >
                Remove matter
              </button>
            )}
          </div>
          {!p.obligations.length && <p>Add an obligation first.</p>}
          {m && (
            <Investigation
              m={m}
              obligations={p.obligations}
              update={(patch) =>
                change({
                  matters: p.matters.map((v, i) =>
                    i === index ? { ...v, ...patch } : v,
                  ),
                })
              }
            />
          )}
        </>
      )}
      {tab === "Document review" && (
        <ContractReview
          register={p}
          events={[...events, ...pending]}
          actor={actor}
          wait={wait}
          attach={(e) => attach((prev) => [...prev, e])}
          change={(contracts) => change({ contracts })}
        />
      )}
      {tab === "Conclusion" && (
        <>
          <Summary p={p} />
          <section className="group">
            <h3>Evidence and reporting</h3>
            <p>
              Use the ASA 250 request in Representations or document a separate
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
                    Reviewed ASA 250 request · {short(letter)}
                  </option>
                )}
              </select>
            </label>
            {p.letter === letter &&
              r.record?.clauses
                .slice(3)
                .filter((c) => c.reference === "ASA 250")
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
        <button onClick={() => submit(false)}>Save assessment draft</button>
        <button onClick={stop}>Cancel</button>
      </div>
    </fieldset>
  );
}
export function LawsDesk(desk: Desk) {
  return (
    <AssessmentDesk
      desk={desk}
      kind="laws"
      title="Laws and regulations"
      standard="ASA 250"
      startLabel="Start assessment"
      reviseLabel="Revise assessment"
      description="Map relevant obligations, investigate possible non-compliance and evaluate reporting duties."
      initial={initialLaws}
      Editor={Editor}
      Details={Details}
    />
  );
}
