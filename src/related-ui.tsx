import { useMemo, useRef, useState } from "react";
import {
  Building2,
  UsersRound,
  ListChecks,
  Plus,
  CircleDollarSign,
} from "lucide-react";
import { Sign, type Props } from "./engagement";
import { readiness } from "./audit";
import { current, event, money, uuid, type Event } from "./core";
import { identity } from "./quality";
import {
  confirmed,
  exposure,
  keyOf,
  listingEvents,
  origins,
  outstanding,
  pathFor,
  procedures,
  relatedSchema,
  relatedTarget,
  relationships,
  results,
  reviewRefs,
  testAmount,
  validateRelated,
  type Listing,
  type Party,
  type Related,
  type Test,
} from "./related";

type Desk = Props & {
  canPrepare: boolean;
  canReview: boolean;
  open: (view: "Workpapers" | "Risks" | "Workbench") => void;
};
const blank: Related = {
  kind: "related",
  ready: false,
  parties: [],
  tests: [],
  population: [],
  paper: null,
  resolution: "",
  enquiry: "",
  controls: "",
  inspection: "",
  fraud: "",
  scope: "",
  disclosure: "",
  representations: "",
  governance: "",
  conclusion: "",
};
const stages = ["Relationships", "Transactions", "Assessment"] as const;
const response =
  "Team notification, further enquiries, control failure, additional procedures and fraud implications";
const partyName = (v: Party) => v.name || "Unnamed party";
function rowLabel(v: Listing) {
  const r = v.payload.value;
  return [
    r.supplier,
    r.invoice,
    r.date,
    money(r.cents),
    r.source + " · line " + r.line,
  ].join(" · ");
}
function sourceLabel(v?: Event) {
  const p = v?.payload;
  return v
    ? (p?.kind === "paper" ? p.title : p?.kind === "risk" ? p.area : "Source") +
        " · " +
        v.id.slice(0, 8)
    : "Pending";
}
function MatchMap({ p, entity }: { p: Related; entity: string }) {
  if (!p.parties.length)
    return (
      <p>
        No parties recorded. Document enquiries and the evidence for any nil
        conclusion in Assessment.
      </p>
    );
  const byId = new Map(p.parties.map((v) => [v.id, v]));
  return (
    <section className="group partyMap">
      <h3>
        <Building2 /> {entity}
      </h3>
      {p.parties.map((v) => (
        <div className="partyLine" key={v.id}>
          {v.via && (
            <>
              <span>{byId.get(v.via)?.name || "Unnamed party"}</span> →{" "}
            </>
          )}
          <strong>{partyName(v)}</strong>
          <small>
            {v.nature} · {v.origin}
          </small>
        </div>
      ))}
    </section>
  );
}
function Summary({ p, rows }: { p: Related; rows: Map<string, Listing> }) {
  const amounts = exposure(p, rows);
  return (
    <div className="qSteps">
      <div>
        <UsersRound />
        <small>Related parties</small>
        <strong>{p.parties.length}</strong>
      </div>
      <div>
        <ListChecks />
        <small>Confirmed tests</small>
        <strong>
          {p.tests.filter(confirmed).length} of {p.tests.length}
        </strong>
      </div>
      <div>
        <CircleDollarSign />
        <small>Gross value · AUD</small>
        <strong>{money(amounts.gross)}</strong>
      </div>
    </div>
  );
}
function Details({
  pick,
  p,
  events,
  entity,
}: {
  p: Related;
  events: Event[];
  pick: Props["pick"];
  entity: string;
}) {
  const byId = new Map(events.map((v) => [v.id, v]));
  const rows = new Map(listingEvents(events).map((v) => [v.id, v]));
  const label = (id: string | null) => sourceLabel(byId.get(id ?? ""));
  return (
    <>
      <Summary p={p} rows={rows} />
      <MatchMap p={p} entity={entity} />
      {p.resolution && <p>Resolution · {p.resolution}</p>}
      {p.parties.map((v) => (
        <details key={v.id} className="group">
          <summary>
            {partyName(v)} · {v.nature}
          </summary>
          <p>{[entity, ...pathFor(v, p.parties).map(partyName)].join(" → ")}</p>
          {v.aliases.length > 0 && <p>Aliases · {v.aliases.join(", ")}</p>}
          <p>{v.basis}</p>
          <p>
            {v.origin} · {v.response}
          </p>
        </details>
      ))}
      <h3>Transaction testing · {p.population.length} listing rows</h3>
      <p>
        Net value · {money(exposure(p, rows).net)} AUD · Each confirmed listing
        row counts once.
      </p>
      {!p.tests.length && <p>No transaction tests recorded.</p>}
      {p.tests.map((t) => (
        <details className="group" key={t.id}>
          <summary>
            {p.parties.find((v) => v.id === t.party)?.name} · {t.result} ·{" "}
            {testAmount(t, rows) === null
              ? "Pending"
              : money(testAmount(t, rows)!)}
          </summary>
          <p>
            {t.row
              ? rowLabel(rows.get(t.row)!)
              : t.reference + " · " + (t.date ?? "Undated")}
          </p>
          {t.row && (
            <button
              onClick={() => {
                const row = rows.get(t.row!);
                if (row) pick({ ...row.payload.value, id: row.target });
              }}
            >
              Open listing row
            </button>
          )}
          <p>{t.finding}</p>
          {t.paper && <p>Workpaper · {label(t.paper)}</p>}
          {t.risk && <p>Significant risk · {label(t.risk)}</p>}
          {t.terms && <p>Contract and rationale · {t.terms}</p>}
          {t.approval && <p>Authorisation · {t.approval}</p>}
          {t.arm && <p>Arm’s length evidence · {t.support}</p>}
          {t.omitted && <p>Previously undisclosed · {t.response}</p>}
        </details>
      ))}
      <section className="group">
        <h3>Assessment · {label(p.paper)}</h3>
        {Object.entries(procedures).map(([key, title]) => (
          <p key={key}>
            <small>{title}</small>
            {p[key as keyof typeof procedures] || "Pending"}
          </p>
        ))}
      </section>
    </>
  );
}
function Parties({
  p,
  entity,
  change,
}: {
  p: Related;
  entity: string;
  change: (patch: Partial<Related>) => void;
}) {
  const [selected, choose] = useState(p.parties[0]?.id);
  const v = p.parties.find((r) => r.id === selected);
  function update(patch: Partial<Party>) {
    change({
      parties: p.parties.map((r) =>
        r.id === selected ? { ...r, ...patch } : r,
      ),
    });
  }
  function add() {
    const id = uuid();
    change({
      parties: [
        ...p.parties,
        {
          id,
          name: "",
          nature: "Other",
          via: null,
          aliases: [],
          basis: "",
          origin: "Management",
          response: "",
        },
      ],
    });
    choose(id);
  }
  return (
    <>
      <MatchMap p={p} entity={entity} />
      <div className="qActions">
        {p.parties.length > 0 && (
          <select
            aria-label="Edit party"
            value={selected}
            onChange={(e) => choose(e.target.value)}
          >
            {p.parties.map((r) => (
              <option value={r.id} key={r.id}>
                {partyName(r)}
              </option>
            ))}
          </select>
        )}
        <button disabled={p.parties.length >= 250} onClick={add}>
          <Plus />
          Add party
        </button>
      </div>
      {v && (
        <section className="group" key={v.id}>
          <div className="riskGrid">
            <label>
              Party name
              <input
                name="partyName"
                value={v.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label>
              Connected through
              <select
                name="via"
                value={v.via ?? ""}
                onChange={(e) => update({ via: e.target.value || null })}
              >
                <option value="">{entity}</option>
                {p.parties
                  .filter(
                    (r) => !pathFor(r, p.parties).some((x) => x.id === v.id),
                  )
                  .map((r) => (
                    <option value={r.id} key={r.id}>
                      {partyName(r)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Relationship to that entity
              <select
                name="nature"
                value={v.nature}
                onChange={(e) =>
                  update({ nature: e.target.value as Party["nature"] })
                }
              >
                {relationships.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Identification
              <select
                name="origin"
                value={v.origin}
                onChange={(e) =>
                  update({ origin: e.target.value as Party["origin"] })
                }
              >
                {origins.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Supplier aliases · one per line
            <textarea
              name="aliases"
              value={v.aliases.join("\n")}
              onChange={(e) => update({ aliases: e.target.value.split("\n") })}
            />
          </label>
          <label>
            Nature, changes, interests and evidence for this relationship
            <textarea
              name="basis"
              value={v.basis}
              onChange={(e) => update({ basis: e.target.value })}
            />
          </label>
          {v.origin === "Previously undisclosed" && (
            <label>
              {response}
              <textarea
                name="partyResponse"
                value={v.response}
                onChange={(e) => update({ response: e.target.value })}
              />
            </label>
          )}
          {p.tests.some((t) => t.party === v.id) ||
          p.parties.some((r) => r.via === v.id) ? (
            <p>
              Reassign linked parties and remove dependent tests before removing
              this party.
            </p>
          ) : (
            <button
              onClick={() => {
                const parties = p.parties.filter((r) => r.id !== v.id);
                change({ parties });
                choose(parties[0]?.id);
              }}
            >
              Remove party
            </button>
          )}
        </section>
      )}
    </>
  );
}
function Editor({
  desk,
  base,
  entity,
  parents,
  stop,
}: {
  desk: Desk;
  base: Related;
  entity: string;
  parents: string[];
  stop: () => void;
}) {
  const { actor, events, append } = desk;
  const [p, set] = useState({ ...base, resolution: "" }),
    [tab, switchTab] = useState<(typeof stages)[number]>(stages[0]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const message = useRef<HTMLParagraphElement>(null);
  const { related, invalid } = useMemo(() => readiness(events), [events]);
  const { heads, approved } = useMemo(() => current(events), [events]);
  const byId = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const listings = useMemo(() => listingEvents(events), [events]);
  const rows = useMemo(
    () => new Map(listings.map((e) => [e.id, e])),
    [listings],
  );
  const active = [...heads.values()]
    .filter((g) => g.length === 1 && !invalid.has(g[0].target))
    .flat()
    .filter((e) => approved.has(e.id));
  const papers = active.filter(
    (e) => e.payload.kind === "paper" && e.payload.ready,
  );
  const risks = active.filter(
    (e) =>
      e.payload.kind === "risk" &&
      e.payload.ready &&
      !e.payload.retirement &&
      e.payload.assessment === "Significant",
  );
  function source(
    id: string | null,
    options: Event[],
    update: (id: string | null) => void,
  ) {
    return (
      <select value={id ?? ""} onChange={(e) => update(e.target.value || null)}>
        <option value="">Choose a reviewed revision</option>
        {id && !options.some((e) => e.id === id) && (
          <option value={id}>Reassess · {sourceLabel(byId.get(id))}</option>
        )}
        {options.map((e) => (
          <option key={e.id} value={e.id}>
            {sourceLabel(e)}
          </option>
        ))}
      </select>
    );
  }
  function change(patch: Partial<Related>) {
    fail("");
    set((v) => ({ ...v, ...patch }));
  }
  const [party, chooseParty] = useState(""),
    [query, search] = useState(""),
    [selected, choose] = useState(p.tests[0]?.id);
  const selectedParty = p.parties.find((v) => v.id === party) ?? p.parties[0];
  const focus = p.tests.find((v) => v.id === selected);
  const matches = useMemo(() => {
    try {
      return { items: outstanding(p, listings), error: "" };
    } catch (e) {
      return { items: [], error: (e as Error).message };
    }
  }, [p.parties, p.tests, listings]);
  function addTest(v: string, row: string | null) {
    const id = uuid();
    change({
      tests: [
        ...p.tests,
        {
          id,
          party: v,
          row,
          result: "Pending",
          reference: "",
          amount: "",
          date: null,
          arm: false,
          support: "",
          omitted: false,
          response: "",
          terms: "",
          approval: "",
          finding: "",
          paper: null,
          risk: null,
        },
      ],
    });
    choose(id);
  }
  function update(patch: Partial<Test>) {
    change({
      tests: p.tests.map((v) => (v.id === selected ? { ...v, ...patch } : v)),
    });
  }
  const changed =
    related.versions.length !== parents.length ||
    related.versions.some((v) => !parents.includes(v.id));
  async function save(ready: boolean) {
    wait(true);
    fail("");
    try {
      const parsed = relatedSchema.safeParse({
        ...p,
        parties: p.parties.map((v) => ({
          ...v,
          aliases: v.aliases.filter((a) => a.trim()),
          response: v.origin === "Management" ? "" : v.response,
        })),
        population: [...rows.keys()].sort(),
        ready,
      });
      if (!parsed.success) throw Error(parsed.error.issues[0].message);
      const data = parsed.data;
      const eng = events[0].eng,
        target = relatedTarget(eng);
      validateRelated(event(eng, data, target, parents, actor), byId);
      const valid = new Set(active.map((e) => e.id));
      if (ready && reviewRefs(data).some((id) => !valid.has(id)))
        throw Error("Refresh and review all linked workpapers and risks.");
      await append(data, target, parents, stop);
    } catch (e) {
      fail((e as Error).message);
      requestAnimationFrame(() => message.current?.focus());
    } finally {
      wait(false);
    }
  }
  const chosen = new Set(
    p.tests.filter((t) => t.party === selectedParty?.id).map((t) => t.row),
  );
  const partyLabel = (id: string) =>
    p.parties.find((v) => v.id === id)?.name || "Unnamed party";
  return (
    <fieldset disabled={busy || !desk.canPrepare}>
      <div className="switchView">
        {stages.map((s) => (
          <button key={s} aria-pressed={s === tab} onClick={() => switchTab(s)}>
            {s}
          </button>
        ))}
      </div>
      {tab === "Relationships" && (
        <Parties p={p} entity={entity} change={change} />
      )}
      {tab === "Transactions" && (
        <>
          <h3>
            {matches.items.length} unassigned matches · {rows.size} listing rows
          </h3>
          <p>
            Supplier names and aliases are compared after normalising case,
            punctuation and spacing. Inspect the underlying documents. Search
            for additional rows or record a transaction outside the listing.
          </p>
          {matches.error && <p role="alert">{matches.error}</p>}
          {matches.items.slice(0, 10).map((v) => (
            <button
              key={keyOf(v)}
              className="doc"
              onClick={() => addTest(v.party, v.row)}
            >
              <Plus />
              {partyLabel(v.party)} · {rowLabel(rows.get(v.row)!)}
            </button>
          ))}
          {matches.items.length > 10 && (
            <small>Showing the first 10 unassigned matches.</small>
          )}
          {selectedParty ? (
            <details className="group">
              <summary>Add another transaction</summary>
              <label>
                Related party
                <select
                  value={selectedParty.id}
                  onChange={(e) => chooseParty(e.target.value)}
                >
                  {p.parties.map((v) => (
                    <option key={v.id} value={v.id}>
                      {partyName(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Search supplier, invoice or description
                <input
                  type="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {query.trim() &&
                listings
                  .filter(
                    (e) =>
                      !chosen.has(e.id) &&
                      (rowLabel(e) + " " + e.payload.value.description)
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()),
                  )
                  .slice(0, 20)
                  .map((e) => (
                    <button
                      key={e.id}
                      className="doc"
                      onClick={() => addTest(selectedParty.id, e.id)}
                    >
                      {rowLabel(e)}
                    </button>
                  ))}
              <button onClick={() => addTest(selectedParty.id, null)}>
                <Plus />
                Outside listing
              </button>
            </details>
          ) : (
            <p>Add parties in Relationships to start testing.</p>
          )}
          {!!p.tests.length && (
            <label>
              Transaction tests ·{" "}
              {p.tests.filter((t) => t.result === "Pending").length} pending
              <select
                name="test"
                value={selected}
                onChange={(e) => choose(e.target.value)}
              >
                {p.tests.map((t, i) => (
                  <option key={t.id} value={t.id}>
                    {i + 1} · {partyLabel(t.party)} · {t.result} ·{" "}
                    {t.row
                      ? rows.get(t.row)?.payload.value.invoice
                      : t.reference}
                  </option>
                ))}
              </select>
            </label>
          )}
          {focus && (
            <section className="group" key={focus.id}>
              <h3>{partyLabel(focus.party)}</h3>
              {focus.row ? (
                <p>
                  {rowLabel(rows.get(focus.row)!)}
                  <br />
                  {rows.get(focus.row)?.payload.value.description}
                </p>
              ) : (
                <>
                  <label>
                    Source reference and nature
                    <input
                      name="reference"
                      value={focus.reference}
                      onChange={(e) => update({ reference: e.target.value })}
                    />
                  </label>
                  <div className="riskGrid">
                    <label>
                      Date
                      <input
                        name="date"
                        type="date"
                        value={focus.date ?? ""}
                        onChange={(e) =>
                          update({ date: e.target.value || null })
                        }
                      />
                    </label>
                    <label>
                      Signed amount · AUD
                      <input
                        name="amount"
                        value={focus.amount}
                        onChange={(e) => update({ amount: e.target.value })}
                      />
                    </label>
                  </div>
                </>
              )}
              <label>
                Assessment of transaction
                <select
                  name="result"
                  value={focus.result}
                  onChange={(e) => {
                    const result = e.target.value as Test["result"];
                    update({
                      result,
                      ...(result === "Unrelated"
                        ? {
                            arm: false,
                            omitted: false,
                            paper: null,
                            support: "",
                            response: "",
                          }
                        : {}),
                      ...(result !== "Significant outside normal course"
                        ? { risk: null, terms: "", approval: "" }
                        : {}),
                    });
                  }}
                >
                  {results.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Evidence, purpose, terms and conclusion or reason for exclusion
                <textarea
                  name="finding"
                  value={focus.finding}
                  onChange={(e) => update({ finding: e.target.value })}
                />
              </label>
              {confirmed(focus) && (
                <>
                  <label>
                    Supporting workpaper
                    {source(focus.paper, papers, (paper) => update({ paper }))}
                  </label>
                  {focus.result === "Significant outside normal course" && (
                    <>
                      <label>
                        Significant risk
                        {source(focus.risk, risks, (risk) => update({ risk }))}
                      </label>
                      <label>
                        Contract, business rationale, management explanation and
                        accounting
                        <textarea
                          name="terms"
                          value={focus.terms}
                          onChange={(e) => update({ terms: e.target.value })}
                        />
                      </label>
                      <label>
                        Authorisation and approval evidence
                        <textarea
                          name="approval"
                          value={focus.approval}
                          onChange={(e) => update({ approval: e.target.value })}
                        />
                      </label>
                    </>
                  )}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={focus.arm}
                      onChange={(e) =>
                        update({ arm: e.target.checked, support: "" })
                      }
                    />
                    Management asserts arm’s length terms
                  </label>
                  {focus.arm && (
                    <label>
                      Comparable terms, contrary evidence and assessment
                      <textarea
                        name="support"
                        value={focus.support}
                        onChange={(e) => update({ support: e.target.value })}
                      />
                    </label>
                  )}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={focus.omitted}
                      onChange={(e) =>
                        update({ omitted: e.target.checked, response: "" })
                      }
                    />
                    Transaction previously undisclosed
                  </label>
                  {focus.omitted && (
                    <label>
                      {response}
                      <textarea
                        name="response"
                        value={focus.response}
                        onChange={(e) => update({ response: e.target.value })}
                      />
                    </label>
                  )}
                </>
              )}
              <button
                onClick={() => {
                  const tests = p.tests.filter((v) => v.id !== focus.id);
                  change({ tests });
                  choose(tests[0]?.id);
                }}
              >
                Remove test
              </button>
            </section>
          )}
        </>
      )}
      {tab === "Assessment" && (
        <>
          <Summary p={p} rows={rows} />
          <section className="group">
            <label>
              Assessment workpaper
              {source(p.paper, papers, (paper) => change({ paper }))}
            </label>
            {Object.entries(procedures).map(([key, title]) => (
              <label key={key}>
                {title}
                <textarea
                  name={key}
                  value={p[key as keyof typeof procedures]}
                  onChange={(e) => change({ [key]: e.target.value })}
                />
              </label>
            ))}
          </section>
        </>
      )}
      {parents.length > 1 && (
        <label>
          How did you reconcile these registers?
          <textarea
            name="resolution"
            value={p.resolution}
            onChange={(e) => change({ resolution: e.target.value })}
          />
        </label>
      )}
      {changed && (
        <p>
          New work arrived. Save a separate draft and reconcile the versions.
        </p>
      )}
      {error && (
        <p role="alert" tabIndex={-1} ref={message}>
          {error}
        </p>
      )}
      <div className="qActions">
        <button
          className="primary"
          disabled={changed}
          onClick={() => save(true)}
        >
          Submit for review
        </button>
        <button onClick={() => save(false)}>Save register draft</button>
        <button onClick={stop}>Cancel</button>
      </div>
    </fieldset>
  );
}
export function RelatedDesk(desk: Desk) {
  const { events, actor, open, canPrepare, canReview } = desk;
  const { related } = readiness(events);
  const { versions, status } = related;
  const [showHistory, toggleHistory] = useState(false);
  const [draft, edit] = useState<{ base: Related; parents: string[] }>();
  const top = useRef<HTMLDivElement>(null);
  const root = events.find((v) => v.payload.kind === "eng")?.payload;
  const entity = root?.kind === "eng" ? root.name : "Audited entity";
  const history = events.filter(
    (v) => v.payload.kind === "related" && !versions.includes(v),
  );
  function start(base: Related) {
    edit({ base, parents: versions.map((v) => v.id) });
    top.current?.scrollIntoView();
  }
  return (
    <div className="quality related" ref={top}>
      <div className="heading">
        <h2>Related parties</h2>
        <b className="riskStatus">{draft ? "Editing" : status}</b>
      </div>
      {draft ? (
        <Editor
          desk={desk}
          entity={entity}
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
              <h3>Identify relationships and test transactions · ASA 550</h3>
              <p>
                Map direct and indirect interests, compare names against
                Workbench suppliers and investigate transactions outside the
                listing. Save a register to include it in completion and
                reporting.
              </p>
              <div className="qActions">
                {canPrepare && (
                  <button className="primary" onClick={() => start(blank)}>
                    Start register
                  </button>
                )}
                {(["Workbench", "Risks", "Workpapers"] as const).map((v) => (
                  <button key={v} onClick={() => open(v)}>
                    {v}
                  </button>
                ))}
              </div>
            </section>
          )}
          {status === "Conflict" && (
            <p>
              Compare the registers. Select one to start from and document how
              you reconciled the changes.
            </p>
          )}
          {["Reassess", "Pending source review"].includes(status) && (
            <p>
              Revisit the current listing and check supporting workpapers and
              risk reviews before resubmitting.
            </p>
          )}
          {versions.map(
            (e) =>
              e.payload.kind === "related" && (
                <article key={e.id}>
                  <div className="heading">
                    <h3>
                      {e.by} · {new Date(e.at).toLocaleString()}
                    </h3>
                    {canPrepare && (
                      <button
                        onClick={() => {
                          if (e.payload.kind === "related") start(e.payload);
                        }}
                      >
                        {versions.length > 1
                          ? "Use this register"
                          : "Revise register"}
                      </button>
                    )}
                  </div>
                  <Details
                    p={e.payload}
                    events={events}
                    entity={entity}
                    pick={desk.pick}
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
            <details onToggle={(e) => toggleHistory(e.currentTarget.open)}>
              <summary>Previous revisions · {history.length}</summary>
              {showHistory &&
                history.map(
                  (e) =>
                    e.payload.kind === "related" && (
                      <details key={e.id}>
                        <summary>
                          {e.by} · {e.at}
                        </summary>
                        <Details
                          p={e.payload}
                          events={events}
                          entity={entity}
                          pick={desk.pick}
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
