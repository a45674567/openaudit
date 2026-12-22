import { OtherInformation } from "./other-information-ui";
import { informationRefs, validateCopies } from "./other-information";
import { retainedPdf } from "./retained";
import { KeyMatters } from "./kam-ui";
import { limited } from "./claims";
import { disclaimer } from "./representations";
import { matchesEstimates } from "./estimates";
import { useState } from "react";
import { Download, ScrollText } from "lucide-react";
import { decimal, money, type Event } from "./core";
import { readiness } from "./audit";
import { Sign, type Props } from "./engagement";
import { download } from "./files";
import { toCents } from "./balance";
import { draftFile } from "./report-print";
import {
  priorFields,
  classes,
  findings,
  topics,
  matters,
  opinions,
  reportSchema,
  reportTarget,
  reportSections,
  opinionGuide,
  reportSources,
  mappedFigures,
  forecastGap,
  statements,
  sourceIssue,
  type Report,
  type Figure,
} from "./reporting";

type Screen = Props & { canPrepare: boolean };
type Audit = ReturnType<typeof readiness>;
const tabs = [
  "Statements",
  "Disclosures",
  "Opinion",
  "Key audit matters",
  "Other information",
  "Draft",
] as const;
function empty(): Report {
  const current = {
    operating: null,
    investing: null,
    financing: null,
    exchange: null,
    owners: null,
  };
  return {
    kind: "report",
    ready: false,
    lead: null,
    balance: null,
    register: null,
    closing: null,
    mapping: [],
    current,
    prior: { ...current, openingCash: null, openingEquity: null },
    movementSource: "",
    cashExplanation: "",
    checks: topics.map((topic) => ({
      topic,
      finding: "Pending",
      reference: "",
    })),
    framework: "",
    recipient: "",
    periodEnd: null,
    reportDate: null,
    matter: "Undecided",
    pervasive: false,
    opinion: "Undecided",
    rationale: "",
    basis: "",
    governance: "",
    independence: "",
    uncertainty: "Not selected",
    uncertaintyNote: "",
    emphasis: "",
    emphasisRef: "",
    other: "",
    eligibility: "",
    management: "",
    auditor: "",
  };
}
function attach(p: Report, id: string, a: Audit) {
  // A communication ID can be retained across revisions even when the recipient or text changes.
  function assessment(revision?: string) {
    if (!p.kam || revision === p.governanceRevision) return p.kam;
    return {
      ...p.kam,
      notice: null,
      record: "",
      candidates: p.kam.candidates.map((c) => ({ ...c, source: null })),
    };
  }
  const schedule = a.leads.find(
    (l) => l.status === "Reviewed" && l.group[0].id === id,
  )?.group[0];
  const lead = schedule?.payload;
  if (!schedule || lead?.kind !== "lead")
    return {
      ...p,
      lead: null,
      balance: null,
      register: null,
      kam: assessment(),
      services: undefined,
      procedures: undefined,
      governanceRevision: undefined,
      claims: undefined,
      laws: undefined,
      representations: undefined,
      related: undefined,
      group: undefined,
      estimates: undefined,
      closing: null,
      mapping: [],
    };
  const register =
    a.misstatements.status === "Reviewed"
      ? a.misstatements.register[0].id
      : null;
  const closing =
    a.closing.status === "Reviewed" ? a.closing.group[0] : undefined;
  const c = closing?.payload.kind === "closing" ? closing.payload : undefined;
  const previous = new Map(p.mapping.map((v) => [v.caption, v.section]));
  const mapping = [...new Set(lead.lines.map((v) => v.caption))].map(
    (caption) => ({
      caption,
      section: previous.get(caption) ?? ("Unassigned" as const),
    }),
  );
  return {
    ...p,
    lead: schedule.id,
    balance: lead.balance,
    register,
    checks:
      p.related === a.related.id
        ? p.checks
        : p.checks.map((v) =>
            v.topic === "Related parties"
              ? { ...v, finding: "Pending" as const, reference: "" }
              : v,
          ),
    kam: assessment(a.governance.id),
    services: a.services.id,
    procedures: a.procedures.id,
    governanceRevision: a.governance.id,
    claims: a.claims.id,
    laws: a.laws.id,
    representations: a.representations.id,
    related: a.related.id,
    group: a.groupAudit.balance === lead.balance ? a.groupAudit.id : undefined,
    estimates: a.estimates.ids.length ? a.estimates.ids : undefined,
    closing: closing?.id ?? null,
    mapping,
    periodEnd: c?.periodEnd ?? p.periodEnd,
    reportDate: c?.report ?? p.reportDate,
    ...(c?.conclusion === "Basis appropriate, material uncertainty"
      ? {}
      : { uncertainty: "Not selected" as const, uncertaintyNote: "" }),
  };
}
const notes = {
  cashExplanation: "Explain the forecast difference and supporting evidence",
  movementSource: "Cash and equity movement sources and tie-out",
  rationale: "Materiality, pervasiveness and evidence assessment",
  basis: "Basis paragraph · standards, evidence and any modification",
  governance: "Communication with those charged with governance",
  independence: "Independence and ethical responsibilities paragraph",
  uncertaintyNote:
    "Going concern note reference and uncertainty, or disclosure omission",
  emphasis: "Emphasis of Matter paragraph",
  other: "Other Matter paragraph",
  eligibility:
    "Why the paragraphs qualify, including key audit matter considerations",
  management: "Management responsibilities paragraph",
  auditor: "Auditor responsibilities paragraph",
};
const titles = {
  framework: "Fair presentation framework",
  recipient: "Addressee",
  emphasisRef: "Emphasis note reference",
};
const keys = <T extends object>(v: T) => Object.keys(v) as (keyof T)[];
function AmountTables({ p, figures }: { p: Report; figures: Figure[] }) {
  const { lines, checks, complete } = statements(p, figures);
  return (
    <>
      <section className="group">
        <h3>Reconciliation · AUD</h3>
        <small>
          Differences against financial position. Both columns must be zero.
        </small>
        {!complete && (
          <p>
            Complete the movements for both periods to reconcile equity and
            cash.
          </p>
        )}
        <table aria-label="Reconciliation differences">
          <thead>
            <tr>
              <th>Control</th>
              <th>Current</th>
              <th>Prior</th>
            </tr>
          </thead>
          <tbody>
            {checks.map((c) => (
              <tr key={c.label} className={c.current || c.prior ? "gap" : ""}>
                <td>{c.label}</td>
                <td>{money(c.current)}</td>
                <td>{money(c.prior)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {[...new Set(lines.map((l) => l.statement))].map((title) => (
        <section key={title} className="group">
          <h3>{title}</h3>
          <table aria-label={title}>
            <thead>
              <tr>
                <th>AUD</th>
                <th>Current</th>
                <th>Prior</th>
              </tr>
            </thead>
            <tbody>
              {lines
                .filter((l) => l.statement === title)
                .map((l, i) => (
                  <tr className={l.total ? "total" : ""} key={i}>
                    <td>{l.label}</td>
                    <td>{money(l.current)}</td>
                    <td>{money(l.prior)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}
function ReportPanel({
  initial,
  e,
  props,
  a,
  finish,
}: {
  initial: Report;
  e?: Event;
  props: Screen;
  a: Audit;
  finish?: (p?: Report, attachments?: Event[]) => void;
}) {
  const { events } = props;
  const [p, set] = useState(initial),
    [error, fail] = useState(""),
    [tab, choose] = useState<(typeof tabs)[number]>(
      e && e.payload.kind === "report" && e.payload.ready
        ? "Draft"
        : "Statements",
    );
  const [raw, enter] = useState<Record<string, string>>({});
  const editing = !!finish;
  function update(patch: Partial<Report>) {
    set((prev) => ({ ...prev, ...patch }));
    fail("");
  }
  const root = events.find((x) => x.payload.kind === "eng")?.payload;
  const name = root?.kind === "eng" ? root.name : "";
  const [pending, attachPdf] = useState<Event[]>([]);
  const [uploading, setUploading] = useState(false);
  const byId = new Map([...events, ...pending].map((v) => [v.id, v]));
  async function upload(file: File) {
    setUploading(true);
    fail("");
    try {
      const doc = await retainedPdf(
        file,
        events[0].eng,
        props.actor,
        Array.from(byId.values()),
        "annualPages",
      );
      if (!byId.has(doc.id)) attachPdf((v) => [...v, doc]);
      return doc;
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  }
  const schedules = a.leads
    .filter((l) => l.status === "Reviewed")
    .map((l) => l.group[0]);
  const status = a.reporting.status;
  const expected = attach(p, p.lead ?? "", a);
  const stale =
    p.lead &&
    (!matchesEstimates(p.estimates, a.estimates.ids) ||
      expected.services !== p.services ||
      expected.procedures !== p.procedures ||
      expected.governanceRevision !== p.governanceRevision ||
      expected.claims !== p.claims ||
      expected.laws !== p.laws ||
      expected.representations !== p.representations ||
      expected.related !== p.related ||
      expected.group !== p.group ||
      expected.lead !== p.lead ||
      expected.register !== p.register ||
      expected.closing !== p.closing);
  const blocked =
    a.services.blocked ||
    a.procedures.blocked ||
    a.governance.blocked ||
    a.claims.blocked ||
    a.laws.blocked ||
    a.representations.blocked ||
    a.related.blocked ||
    a.groupAudit.blocked ||
    (a.groupAudit.id !== undefined && p.group !== a.groupAudit.id) ||
    a.estimates.blocked ||
    [a.misstatements.status, a.closing.status].some(
      (v) => !["Not started", "Reviewed"].includes(v),
    );
  const src = reportSources(p, byId);
  const figures = src ? mappedFigures(p, src) : [];
  const sourceName = (id: string | null) => {
    const b = byId.get(id ?? "")?.payload;
    return b?.kind === "balance" ? b.source : "";
  };
  const guide = opinionGuide(p);
  const report = p;
  let amounts = "",
    candidate = { ...p, current: { ...p.current }, prior: { ...p.prior } };
  for (const period of ["prior", "current"] as const)
    for (const k of keys(candidate[period])) {
      const s = raw[period + k];
      if (s !== undefined)
        try {
          candidate[period][k] = s.trim() ? toCents(s) : null;
        } catch {
          amounts = "Use signed AUD amounts with up to two decimal places.";
        }
    }
  const complete =
    p.mapping.length > 0 && p.mapping.every((m) => m.section !== "Unassigned");
  const gap = src && complete ? forecastGap(src, figures) : null;
  function validate(ready: boolean) {
    if (amounts) throw Error(amounts);
    if (stale)
      throw Error(
        "Refresh the reviewed sources and reassess the draft before saving.",
      );
    if (ready && blocked)
      throw Error(
        "Review service organisations, analytical procedures, governance, litigation, laws and regulations, representations, related parties, group audit, estimates, register and finalisation before submitting.",
      );
    if (ready && editing && src?.governance?.listed && !p.kam)
      throw Error("Complete Key audit matters for the listed entity.");
    const result = reportSchema.safeParse({ ...candidate, ready });
    if (!result.success) throw Error(result.error.issues[0].message);
    validateCopies(result.data, events[0].eng, byId);
    if (ready && !src) throw Error("Select a reviewed lead schedule.");
    if (src) {
      const issue = sourceIssue(result.data, src);
      if (issue) throw Error(issue);
    }
    return result.data;
  }
  function save(ready: boolean) {
    try {
      const next = validate(ready);
      const ids = new Set(informationRefs(next));
      finish?.(
        next,
        pending.filter((e) => ids.has(e.id)),
      );
    } catch (err) {
      fail((err as Error).message);
    }
  }
  function note(key: keyof typeof notes) {
    return editing ? (
      <label key={key}>
        {notes[key]}
        <textarea
          name={key}
          maxLength={5000}
          value={p[key]}
          onChange={(v) => update({ [key]: v.target.value })}
        />
      </label>
    ) : p[key] ? (
      <p key={key}>
        <small>{notes[key]}</small>
        {p[key]}
      </p>
    ) : null;
  }
  function field(key: keyof typeof titles) {
    return editing ? (
      <label key={key}>
        {titles[key]}
        <input
          name={key}
          maxLength={240}
          value={p[key]}
          onChange={(v) => update({ [key]: v.target.value })}
        />
      </label>
    ) : (
      <p key={key}>
        <small>{titles[key]}</small>
        {p[key] || "—"}
      </p>
    );
  }
  function movement(k: keyof typeof priorFields, period: "current" | "prior") {
    const record = report[period];
    if (!(k in record)) return <small>From prior close</small>;
    const value = record[k as keyof typeof record],
      key = period + k;
    return editing ? (
      <input
        aria-label={period + " " + priorFields[k]}
        name={key}
        inputMode="decimal"
        value={raw[key] ?? (value === null ? "" : decimal(BigInt(value)))}
        onChange={(v) => {
          enter({ ...raw, [key]: v.target.value });
          fail("");
        }}
      />
    ) : value === null ? (
      "—"
    ) : (
      money(BigInt(value))
    );
  }
  let draft: Report | undefined,
    reason = "";
  if (tab === "Draft")
    try {
      draft = validate(true);
    } catch (err) {
      reason = (err as Error).message;
    }
  async function exportDraft() {
    if (!e || !draft || a.quality.blocked) return;
    try {
      await download(
        "OpenAudit-draft-" + e.id.slice(0, 8) + ".html",
        draftFile(draft, figures, name, e.id, status),
      );
    } catch (err) {
      fail((err as Error).message);
    }
  }
  return (
    <div inert={uploading}>
      <div className="switchView">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              fail("");
              choose(t);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {stale && (
        <p role="alert">
          Sources have changed.{" "}
          {editing
            ? "Refresh sources and check the mapping, figures and conclusions. A changed governance revision requires reselecting key audit matter communications."
            : "Revise this assessment before using the draft."}
        </p>
      )}
      {blocked && (
        <p>
          Reporting needs the current related party register, group audit,
          estimates, misstatement register and finalisation reviewed wherever
          started.
        </p>
      )}
      {a.services.versions.length > 0 && (
        <p>
          Service organisations · {a.services.status}.{" "}
          {a.services.record?.providers.some(
            (s) => s.evidence === "Insufficient",
          )
            ? "Address the evidence limitation under ASA 705."
            : "Check reliance and reporting implications."}
        </p>
      )}
      {a.procedures.versions.length > 0 && (
        <p>
          Analytical procedures · {a.procedures.status}. Revisit unexplained
          differences and the overall conclusion.
        </p>
      )}
      {tab !== "Other information" && a.governance.versions.length > 0 && (
        <p>
          Governance · {a.governance.status}.{" "}
          {a.governance.record?.exchange === "Inadequate"
            ? "Reassess risks and evidence given inadequate two-way communication."
            : "Check significant findings and written communications."}
        </p>
      )}
      {tab !== "Other information" &&
        tab !== "Key audit matters" &&
        a.claims.versions.length > 0 && (
          <p>
            Litigation and claims · {a.claims.status}.{" "}
            {a.claims.record && limited(a.claims.record)
              ? "Assess a qualified opinion or disclaimer for insufficient evidence."
              : "Check provisions, contingent liabilities and new referrals."}
          </p>
        )}
      {tab !== "Other information" &&
        tab !== "Key audit matters" &&
        a.laws.versions.length > 0 && (
          <p>
            Laws and regulations · {a.laws.status}.{" "}
            {a.laws.record?.matters.map((m, i) => (
              <span key={i}>
                Matter {i + 1} · {m.effect}.{" "}
              </span>
            ))}
          </p>
        )}
      {tab !== "Other information" &&
        tab !== "Key audit matters" &&
        a.representations.versions.length > 0 && (
          <p>
            Written representations · {a.representations.status}.{" "}
            {a.representations.record && disclaimer(a.representations.record)
              ? "ASA 580 paragraph 20 requires a disclaimer of opinion."
              : "Check dates, coverage, framework and reliability before reporting."}
          </p>
        )}
      {tab !== "Other information" &&
        tab !== "Key audit matters" &&
        a.related.versions.length > 0 && (
          <p>
            Related parties · {a.related.status}. Revisit the disclosure
            checklist and refresh sources after changes.
          </p>
        )}
      {tab !== "Other information" &&
        tab !== "Key audit matters" &&
        a.groupAudit.versions.length > 0 && (
          <p>
            Group audit · {a.groupAudit.status}. Use a reviewed lead schedule
            for the same consolidated trial balance and refresh sources after
            changes.
          </p>
        )}
      {tab === "Statements" && (
        <>
          <section className="group">
            <h3>Comparative statements</h3>
            {editing ? (
              <label>
                Reviewed lead schedule
                <select
                  name="schedule"
                  value={p.lead ?? ""}
                  onChange={(v) => update(attach(p, v.target.value, a))}
                >
                  <option value="">Choose a schedule</option>
                  {p.lead && !schedules.some((s) => s.id === p.lead) && (
                    <option disabled value={p.lead}>
                      Superseded schedule
                    </option>
                  )}
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.payload.kind === "lead" &&
                        sourceName(s.payload.balance)}{" "}
                      · {s.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>
                {sourceName(p.balance)} · {p.lead?.slice(0, 8)}
              </p>
            )}
            {!schedules.length && (
              <p>
                Reconcile the trial balance in Analytics, then submit and review
                the comparative mapping in Lead schedules.
              </p>
            )}
            {editing && stale && (
              <button onClick={() => update(expected)}>Refresh sources</button>
            )}
            <small>
              {p.services && <>Services · {p.services.slice(0, 8)} · </>}
              {p.procedures && <>Procedures · {p.procedures.slice(0, 8)} · </>}
              {p.governanceRevision && (
                <>Governance · {p.governanceRevision.slice(0, 8)} · </>
              )}
              {p.claims && <>Claims · {p.claims.slice(0, 8)} · </>}
              {p.laws && <>Laws · {p.laws.slice(0, 8)} · </>}
              {p.representations && (
                <>Representations · {p.representations.slice(0, 8)} · </>
              )}
              {p.related && <>Related parties · {p.related.slice(0, 8)} · </>}
              {p.group && <>Group audit · {p.group.slice(0, 8)} · </>}Register ·{" "}
              {p.register?.slice(0, 8) ?? "None linked"} · Finalisation ·{" "}
              {p.closing?.slice(0, 8) ?? "None linked"}
            </small>
            {!!a.estimates.active.length && (
              <details>
                <summary>
                  Current accounting estimates · {a.estimates.active.length}
                </summary>
                {a.estimates.active.map(({ e, p }) => (
                  <p key={e.id}>
                    {p.title} · {p.conclusion} · {p.bias}
                    <br />
                    {p.response}
                  </p>
                ))}
              </details>
            )}
            {src && (
              <>
                <p>
                  Classify each caption from a pre-closing trial balance.
                  Corrections apply once. Income and expenses flow into equity.
                  Amounts below use display signs.
                </p>
                {p.mapping.map((line, i) => (
                  <div className="mapping" key={line.caption}>
                    <div>
                      <strong>{line.caption}</strong>
                      <small>
                        {money(figures[i].current)} current ·{" "}
                        {money(figures[i].prior)} prior
                      </small>
                    </div>
                    {editing ? (
                      <select
                        aria-label={"Classify " + line.caption}
                        value={line.section}
                        onChange={(v) =>
                          update({
                            mapping: p.mapping.map((m, j) =>
                              i === j
                                ? {
                                    ...m,
                                    section: v.target.value as typeof m.section,
                                  }
                                : m,
                            ),
                          })
                        }
                      >
                        {classes.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    ) : (
                      <span>{line.section}</span>
                    )}
                  </div>
                ))}
              </>
            )}
          </section>
          <section className="group">
            <h3>Supplementary movements</h3>
            <small>
              Use signed amounts. Inflows and owner contributions are positive.
              Enter zero explicitly where appropriate.
            </small>
            <table aria-label="Supplementary movements">
              <thead>
                <tr>
                  <th>AUD</th>
                  <th>Current</th>
                  <th>Prior</th>
                </tr>
              </thead>
              <tbody>
                {keys(priorFields).map((k) => (
                  <tr key={k}>
                    <td>{priorFields[k]}</td>
                    <td>{movement(k, "current")}</td>
                    <td>{movement(k, "prior")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {note("movementSource")}
            {gap !== null && (
              <p>
                Opening forecast less adjusted closing cash ·{" "}
                <strong>{money(gap)}</strong>
              </p>
            )}
            {(!!gap || p.cashExplanation) && note("cashExplanation")}
            {amounts && <p role="alert">{amounts}</p>}
          </section>
          {complete && src && !amounts && (
            <AmountTables p={candidate} figures={figures} />
          )}
        </>
      )}
      {tab === "Disclosures" && (
        <section className="group">
          <h3>Disclosure review</h3>
          <p>
            {
              p.checks.filter(
                (c) => c.finding !== "Pending" && c.reference.trim(),
              ).length
            }{" "}
            of {topics.length} documented ·{" "}
            {p.checks.filter((c) => c.finding === "Deficiency").length}{" "}
            deficiencies
          </p>
          <small>
            Starter checklist. Assess the complete applicable requirements
            separately. Record deficiencies in Misstatements and consider the
            reporting effect.
          </small>
          {p.checks.map((c, i) => (
            <div className="disclosure" key={c.topic}>
              <div className="heading">
                <strong>{c.topic}</strong>
                {editing ? (
                  <select
                    aria-label={c.topic}
                    value={c.finding}
                    onChange={(v) =>
                      update({
                        checks: p.checks.map((x, j) =>
                          i === j
                            ? {
                                ...x,
                                finding: v.target.value as typeof c.finding,
                              }
                            : x,
                        ),
                      })
                    }
                  >
                    {findings.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                ) : (
                  <b>{c.finding}</b>
                )}
              </div>
              {editing ? (
                <label>
                  Reference, assessment or reason
                  <textarea
                    name={"check" + i}
                    maxLength={5000}
                    value={c.reference}
                    onChange={(v) =>
                      update({
                        checks: p.checks.map((x, j) =>
                          i === j ? { ...x, reference: v.target.value } : x,
                        ),
                      })
                    }
                  />
                </label>
              ) : (
                <p>{c.reference}</p>
              )}
            </div>
          ))}
        </section>
      )}
      {tab === "Opinion" && (
        <>
          <section className="group">
            <h3>Report details · ASA 700</h3>
            {field("recipient")}
            {field("framework")}
            <div className="riskGrid">
              {(["periodEnd", "reportDate"] as const).map((k) => (
                <label key={k}>
                  {k === "periodEnd" ? "Period end" : "Proposed report date"}
                  <input
                    name={k}
                    type="date"
                    disabled={!editing || !!src?.closing}
                    value={p[k] ?? ""}
                    onChange={(v) => update({ [k]: v.target.value || null })}
                  />
                </label>
              ))}
            </div>
            {src?.closing && (
              <p>
                Finalisation · {src.closing.conclusion}
                <br />
                {src.closing.implications}
              </p>
            )}
            {src?.closing?.conclusion ===
              "Basis appropriate, material uncertainty" && (
              <>
                {editing ? (
                  <label>
                    Material uncertainty disclosure
                    <select
                      name="uncertainty"
                      value={p.uncertainty}
                      onChange={(v) =>
                        update({
                          uncertainty: v.target.value as Report["uncertainty"],
                        })
                      }
                    >
                      {["Not selected", "Adequate", "Inadequate"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <strong>Disclosure · {p.uncertainty}</strong>
                )}
                {note("uncertaintyNote")}
              </>
            )}
          </section>
          <section className="group">
            <h3>Opinion assessment · ASA 705</h3>
            {src?.register && (
              <p>
                Register · {src.register.conclusion}
                <br />
                Uncorrected exposure · {money(a.exposure)} ·{" "}
                {a.misstatements.comparison}
              </p>
            )}
            <p>
              Disclosure deficiencies ·{" "}
              {p.checks.filter((c) => c.finding === "Deficiency").length}
            </p>
            {editing ? (
              <>
                <label>
                  Principal matter
                  <select
                    name="matter"
                    value={p.matter}
                    onChange={(v) =>
                      update({
                        matter: v.target.value as Report["matter"],
                        pervasive: false,
                      })
                    }
                  >
                    {matters.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                {["Material misstatement", "Evidence limitation"].includes(
                  p.matter,
                ) && (
                  <label className="check">
                    <input
                      name="pervasive"
                      type="checkbox"
                      checked={p.pervasive}
                      onChange={(v) => update({ pervasive: v.target.checked })}
                    />
                    Effects or possible effects are pervasive
                  </label>
                )}
                {p.matter === "Multiple uncertainties" && (
                  <p>
                    Exceptional circumstances only. Explain why the interaction
                    of the uncertainties prevents forming an opinion despite
                    sufficient evidence on each.
                  </p>
                )}
                <p>Opinion guide · {guide}</p>
                <label>
                  Proposed opinion
                  <select
                    name="opinion"
                    value={p.opinion}
                    onChange={(v) =>
                      update({ opinion: v.target.value as Report["opinion"] })
                    }
                  >
                    {opinions.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <p>
                {p.matter}
                {p.pervasive ? " · Pervasive" : ""} · {p.opinion}
              </p>
            )}
            {note("rationale")}
            {note("governance")}
            {note("basis")}
            {note("independence")}
          </section>
          <section className="group">
            <h3>Additional paragraphs · ASA 706</h3>
            <small>
              Optional. Emphasise a fundamental matter already appropriately
              disclosed. Other Matter addresses a matter outside the financial
              report. Assess key audit matters separately. Communicate expected
              wording to governance.
            </small>
            {field("emphasisRef")}
            {note("emphasis")}
            {note("other")}
            {note("eligibility")}
          </section>
          <section className="group">
            <h3>Responsibilities</h3>
            {note("management")}
            {note("auditor")}
          </section>
        </>
      )}
      {tab === "Key audit matters" && (
        <KeyMatters
          p={p}
          governance={src?.governance}
          editing={editing}
          update={update}
        />
      )}
      {tab === "Other information" && (
        <OtherInformation
          report={p}
          lines={
            complete && !amounts ? statements(candidate, figures).lines : []
          }
          editing={editing}
          listed={src?.governance?.listed}
          byId={byId}
          update={update}
          upload={upload}
        />
      )}
      {tab === "Draft" &&
        (draft ? (
          <section className="group previewReport">
            <div className="heading">
              <b>Draft · Synthetic data · Unsigned</b>
              {a.quality.blocked && (
                <span>Download held · {a.quality.status}</span>
              )}
              {!!e &&
                !a.quality.blocked &&
                p.ready &&
                ["Reviewed", "Awaiting review"].includes(status) && (
                  <button onClick={exportDraft}>
                    <Download />
                    Download draft
                  </button>
                )}
            </div>
            <h2>Independent auditor’s report</h2>
            <small>
              {name} · Proposed date {draft.reportDate}
            </small>
            <p>To {draft.recipient}</p>
            {reportSections(draft, name).map(([k, v, sub], i) => (
              <div key={i}>
                {sub ? <h4>{k}</h4> : <h3>{k}</h3>}
                <p>{v}</p>
              </div>
            ))}
            <small>
              Illustrative sections only. Check all required notes, legal
              requirements and additional report sections before any use. Do not
              issue.
            </small>
          </section>
        ) : (
          <section className="group">
            <h3>Draft unavailable</h3>
            <p>{reason}</p>
          </section>
        ))}
      {error && <p role="alert">{error}</p>}
      {editing && (
        <div className="heading">
          <button onClick={() => finish()}>Cancel</button>
          <button onClick={() => save(false)}>Save report draft</button>
          <button className="primary" onClick={() => save(true)}>
            Submit report for review
          </button>
        </div>
      )}
    </div>
  );
}
export function Reporting(props: Screen) {
  const a = readiness(props.events),
    { group, status } = a.reporting;
  const [editor, edit] = useState<{ initial: Report; parents: string[] }>();
  function start(p = empty()) {
    edit({ initial: p, parents: group.map((e) => e.id) });
  }
  return (
    <div className="reporting">
      <div className="heading">
        <h2>Reporting</h2>
        {!!group.length && (
          <b className="riskStatus">{editor ? "Editing" : status}</b>
        )}
      </div>
      {editor ? (
        <ReportPanel
          initial={editor.initial}
          props={props}
          a={a}
          finish={(p, attachments) =>
            p
              ? props.append(
                  p,
                  reportTarget(props.events[0].eng),
                  editor.parents,
                  () => edit(undefined),
                  attachments,
                )
              : edit(undefined)
          }
        />
      ) : (
        <>
          {!group.length && (
            <section className="empty">
              <ScrollText />
              <h3>Financial statements and auditor’s report</h3>
              <p>
                Prepare comparative statements, review disclosures and assess
                the proposed opinion. Drafts are for synthetic engagements only.
              </p>
              {props.canPrepare && (
                <button className="primary" onClick={() => start()}>
                  Start reporting
                </button>
              )}
            </section>
          )}
          {status === "Conflict" && (
            <p className="conflict">
              Compare the competing drafts and choose one to reconcile the
              differences.
            </p>
          )}
          {group.map(
            (e) =>
              e.payload.kind === "report" && (
                <article key={e.id}>
                  <div className="heading">
                    <strong>
                      {e.payload.recipient || "Draft"} · {e.by}
                    </strong>
                    {props.canPrepare && (
                      <button
                        onClick={() =>
                          e.payload.kind === "report" && start(e.payload)
                        }
                      >
                        {status === "Conflict"
                          ? "Use this report"
                          : "Revise report"}
                      </button>
                    )}
                  </div>
                  <ReportPanel initial={e.payload} e={e} props={props} a={a} />
                  {["Reviewed", "Awaiting review"].includes(status) && (
                    <Sign {...props} e={e} />
                  )}
                </article>
              ),
          )}
        </>
      )}
    </div>
  );
}
