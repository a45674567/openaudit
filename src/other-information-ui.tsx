import { useState, useMemo } from "react";
import { Files, Scale, CalendarClock, Plus } from "lucide-react";
import { money, uuid, type Event } from "./core";
import { Choice } from "./assessment-ui";
import { Viewer } from "./viewer";
import type { Report } from "./reporting";
import {
  newInformation,
  newAnnualDocument,
  newComparison,
  compareItem,
  lineIndex,
  lineKey,
  outcomes,
  needsSection,
  type Information,
  type AnnualDocument,
  type StatementLine,
  type Comparison,
} from "./other-information";

function Preview({ source, page }: { source: Event; page: number }) {
  const doc = useMemo(
    () =>
      source.payload.kind === "doc"
        ? { ...source.payload.value, id: source.target }
        : null,
    [source],
  );
  return doc ? (
    <div className="replyPdf">
      <Viewer key={source.id + page} doc={doc} initialPage={page} />
    </div>
  ) : null;
}
function Confirm({ label, remove }: { label: string; remove: () => void }) {
  const [ask, set] = useState(false);
  return ask ? (
    <div className="qActions">
      <button
        onClick={() => {
          set(false);
          remove();
        }}
      >
        Confirm removal
      </button>
      <button onClick={() => set(false)}>Cancel removal</button>
    </div>
  ) : (
    <button onClick={() => set(true)}>{label}</button>
  );
}
type Props = {
  report: Report;
  lines: StatementLine[];
  editing: boolean;
  listed?: boolean;
  byId: Map<string, Event>;
  update: (v: Partial<Report>) => void;
  upload: (file: File) => Promise<Event | undefined>;
};
const value = (n?: bigint) => (n === undefined ? "—" : money(n));
export function OtherInformation({
  report: p,
  lines,
  editing,
  listed,
  byId,
  update,
  upload,
}: Props) {
  const [index, pick] = useState(0),
    [page, show] = useState(0);
  const a = p.otherInformation;
  if (!a)
    return (
      <section className="group">
        <h3>Other information · ASA 720</h3>
        <p>
          Identify the annual report documents, compare selected amounts with
          the financial statements and assess consistency with audit knowledge.
        </p>
        {editing ? (
          <button
            className="primary"
            onClick={() =>
              update({
                otherInformation: newInformation(
                  listed ?? p.kam?.mandate === "Listed entity",
                ),
              })
            }
          >
            Start annual report review
          </button>
        ) : (
          <small>No annual report review recorded in this revision.</small>
        )}
      </section>
    );
  const docs = a.documents,
    d = docs[index],
    source = d?.doc ? byId.get(d.doc) : undefined;
  const pdf = source?.payload.kind === "doc" ? source.payload.value : undefined;
  const checks = docs.flatMap((x) => x.checks);
  const amounts = lineIndex(lines);
  const differences = checks.filter((c) => {
    const n = compareItem(c, amounts).difference;
    return n !== undefined && n !== 0n;
  });
  const obtained = docs.filter((d) => d.received).length;
  function change(v: Partial<Information>) {
    update({ otherInformation: { ...a!, ...v } });
  }
  function patch(v: Partial<AnnualDocument>) {
    change({
      documents: docs.map((x) =>
        x.id === d.id
          ? {
              ...x,
              ...("doc" in v || "received" in v
                ? { outcome: "Pending" as const }
                : {}),
              ...v,
            }
          : x,
      ),
    });
  }
  function switchDocument(i: number) {
    show(0);
    pick(i);
  }
  function field(
    name: string,
    label: string,
    text: string,
    set: (v: string) => void,
    short = false,
  ) {
    if (!editing)
      return text ? (
        <div className="kamNote">
          <small>{label}</small>
          {text}
        </div>
      ) : null;
    const props = {
      name: "oi" + name,
      value: text,
      maxLength: short ? 300 : 4000,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => set(e.target.value),
    };
    return (
      <label>
        {label}
        {short ? <input {...props} /> : <textarea {...props} />}
      </label>
    );
  }
  function note(
    k:
      | "arrangements"
      | "modification"
      | "limitation"
      | "legalBasis"
      | "conclusion",
    label: string,
  ) {
    return field(k, label, a![k], (v) => change({ [k]: v }));
  }
  function entry(
    k: Exclude<
      keyof AnnualDocument,
      "checks" | "doc" | "received" | "due" | "id" | "outcome"
    >,
    label: string,
  ) {
    return field(
      k,
      label,
      d[k],
      (v) => patch({ [k]: v }),
      k === "title" || k === "owner",
    );
  }
  function date(k: "received" | "due", label: string) {
    return editing ? (
      <label>
        {label}
        <input
          name={"oi" + k}
          type="date"
          value={d[k] ?? ""}
          onChange={(e) => patch({ [k]: e.target.value || null })}
        />
      </label>
    ) : (
      <div>
        <small>{label}</small>
        {d[k] || "Expected later"}
      </div>
    );
  }
  function flag(k: "listed" | "mandated", label: string) {
    return editing ? (
      <label className="check">
        <input
          name={"oi" + k}
          type="checkbox"
          checked={a![k]}
          onChange={(e) => change({ [k]: e.target.checked })}
        />
        {label}
      </label>
    ) : (
      <small>
        {label} · {a![k] ? "Yes" : "No"}
      </small>
    );
  }
  function comparison(c: Comparison, i: number) {
    function amend(v: Partial<Comparison>) {
      patch({
        ...("line" in v || "amount" in v || "period" in v
          ? { outcome: "Pending" as const }
          : {}),
        checks: d.checks.map((x) => (x.id === c.id ? { ...x, ...v } : x)),
      });
    }
    const { expected, actual, difference, error } = compareItem(c, amounts);
    const row = amounts.get(c.line);
    return (
      <div key={c.id} className="oiCheck">
        <div className="heading">
          <strong>Comparison {i + 1}</strong>
          {pdf && c.page && c.page <= pdf.annualPages! && (
            <button onClick={() => show(c.page!)}>View page {c.page}</button>
          )}
        </div>
        <div className="oiPair">
          {field(
            "item" + i,
            "Item in annual report",
            c.item,
            (v) => amend({ item: v }),
            true,
          )}
          {editing ? (
            <label>
              Page
              <input
                name={"oipage" + i}
                type="number"
                min="1"
                max={pdf?.annualPages ?? 100000}
                value={c.page ?? ""}
                onChange={(e) =>
                  amend({
                    page: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </label>
          ) : (
            <p>Page {c.page}</p>
          )}
        </div>
        {editing ? (
          <>
            <label>
              Financial statement line
              <select
                name={"oiline" + i}
                value={c.line}
                onChange={(e) => amend({ line: e.target.value })}
              >
                <option value="">Choose a line</option>
                {c.line && !row && (
                  <option value={c.line} disabled>
                    Line unavailable · select again
                  </option>
                )}
                {lines.map((l) => (
                  <option key={lineKey(l)} value={lineKey(l)}>
                    {l.statement} · {l.label}
                    {l.total ? " (total)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="oiPair">
              <label>
                Period
                <select
                  name={"oiperiod" + i}
                  value={c.period}
                  onChange={(e) =>
                    amend({ period: e.target.value as Comparison["period"] })
                  }
                >
                  <option value="current">Current</option>
                  <option value="prior">Prior</option>
                </select>
              </label>
              <label>
                Annual report amount (AUD)
                <input
                  name={"oiamount" + i}
                  maxLength={64}
                  value={c.amount}
                  onChange={(e) => amend({ amount: e.target.value })}
                />
              </label>
            </div>
          </>
        ) : (
          <p>
            {row?.statement} · {row?.label} · {c.period}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="oiFigures">
          <div>
            <small>Annual report</small>
            <strong>{value(actual)}</strong>
          </div>
          <div>
            <small>Financial report</small>
            <strong>{value(expected)}</strong>
          </div>
          <div className={difference ? "gap" : ""}>
            <small>{difference === 0n ? "Agrees" : "Difference"}</small>
            <strong>{value(difference)}</strong>
          </div>
        </div>
        {difference || c.explanation
          ? field(
              "explanation" + i,
              "Explanation and supporting evidence",
              c.explanation,
              (v) => amend({ explanation: v }),
            )
          : null}
        {editing && (
          <Confirm
            label="Remove comparison"
            remove={() =>
              patch({ checks: d.checks.filter((x) => x.id !== c.id) })
            }
          />
        )}
      </div>
    );
  }
  const received = !!d?.received;
  const issue =
    d &&
    ["Corrected other information", "Uncorrected other information"].includes(
      d.outcome,
    );
  const uncorrected = d?.outcome === "Uncorrected other information";
  return (
    <div className="annual">
      <div className="qSteps">
        <div>
          <Files />
          <small>Final versions received</small>
          <strong>
            {obtained} of {docs.length}
          </strong>
        </div>
        <div>
          <Scale />
          <small>Amount comparisons</small>
          <strong>
            {checks.length} · {differences.length} different
          </strong>
        </div>
        <div>
          <CalendarClock />
          <small>Expected later</small>
          <strong>{docs.length - obtained}</strong>
        </div>
      </div>
      <section className="group">
        <h3>Annual report · ASA 720</h3>
        {flag("listed", "Listed entity")}
        {flag(
          "mandated",
          "Law or regulation specifically requires this section",
        )}
        {a.mandated &&
          note(
            "legalBasis",
            "Applicable provision and assessment of prescribed wording",
          )}
        {note(
          "arrangements",
          "Documents agreed with management, planned issue method, timing and access to final versions",
        )}
        <small>
          Assess the position at {p.reportDate || "the proposed report date"}.
          Exclude the financial report and auditor’s report. Only document
          titles and explicitly marked report wording are used in the draft.
        </small>
        {editing && (
          <Confirm
            label="Remove annual report review"
            remove={() => {
              switchDocument(0);
              update({ otherInformation: undefined });
            }}
          />
        )}
      </section>
      <section className="group">
        <div className="heading">
          <h3>Documents</h3>
          {editing && (
            <button
              disabled={docs.length >= 50}
              onClick={() => {
                switchDocument(docs.length);
                change({ documents: [...docs, newAnnualDocument(uuid())] });
              }}
            >
              <Plus />
              Add document
            </button>
          )}
        </div>
        {docs.map((v, i) => (
          <button
            className="kamJump"
            key={v.id}
            aria-pressed={i === index}
            onClick={() => switchDocument(i)}
          >
            <strong>
              {i + 1} · {v.title || "Untitled"}
            </strong>
            <small>
              {v.received ? v.outcome : "Expected"} ·{" "}
              {v.received || v.due || "Date pending"}
            </small>
          </button>
        ))}
      </section>
      {d && (
        <div key={d.id}>
          <section className="group">
            <div className="heading">
              <h3>Document {index + 1}</h3>
              {editing && (
                <Confirm
                  label="Remove document"
                  remove={() => {
                    switchDocument(0);
                    change({ documents: docs.filter((x) => x.id !== d.id) });
                  }}
                />
              )}
            </div>
            {entry("title", "Title for the report")}
            {date("received", "Final version received by report date")}
            {editing && (
              <small>
                Leave the date blank for information expected later. Confirm the
                order of events for same-day receipt.
              </small>
            )}
            {!received ? (
              <>
                {entry(
                  "request",
                  "Written representation request for delivery before issue and management’s response",
                )}
                <div className="oiPair">
                  {entry("owner", "Follow-up owner")}
                  {date("due", "Follow-up due")}
                </div>
                <small>
                  On later receipt, read and compare the final version. Document
                  corrections or actions to inform users. Use File assembly for
                  subsequent work on locked files.
                </small>
              </>
            ) : (
              <>
                {editing && !pdf && (
                  <label>
                    Attach final PDF (up to 20 MB)
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) {
                          const v = await upload(f);
                          if (v) patch({ doc: v.id });
                        }
                      }}
                    />
                  </label>
                )}
                {pdf && (
                  <div className="qActions">
                    <button onClick={() => show(1)}>
                      {"View " + pdf.name}
                    </button>
                    {editing && (
                      <button
                        onClick={() => {
                          show(0);
                          patch({ doc: null });
                        }}
                      >
                        Detach PDF
                      </button>
                    )}
                  </div>
                )}
                {entry(
                  "reference",
                  pdf
                    ? "Additional file reference"
                    : "Retained final version file reference if no PDF",
                )}
              </>
            )}
          </section>
          {received && (
            <>
              <section className="group">
                <h3>Reconcile selected amounts</h3>
                {entry(
                  "work",
                  "Reading procedures, selected items and rationale, including any reason amounts were not compared",
                )}
                {editing && !lines.length && (
                  <small>
                    Complete Statements to select financial report lines.
                  </small>
                )}
                {d.checks.map(comparison)}
                {editing && (
                  <button
                    disabled={d.checks.length >= 100 || checks.length >= 500}
                    onClick={() =>
                      patch({ checks: [...d.checks, newComparison(uuid())] })
                    }
                  >
                    <Plus />
                    Add comparison
                  </button>
                )}
              </section>
              <section className="group">
                <h3>Consistency and response</h3>
                {entry(
                  "knowledge",
                  "Consistency with audit evidence and knowledge of the entity",
                )}
                {entry(
                  "concerns",
                  "Other apparent inconsistencies or misstatements, including unrelated claims",
                )}
                {editing ? (
                  <Choice
                    name="oioutcome"
                    label="Conclusion for this document"
                    value={d.outcome}
                    values={outcomes}
                    onChange={(outcome) => patch({ outcome })}
                  />
                ) : (
                  <strong>{d.outcome}</strong>
                )}
                {d.outcome !== "Consistent" && d.outcome !== "Pending" && (
                  <>
                    {entry(
                      "investigation",
                      "Discussion with management and additional procedures",
                    )}
                    {issue &&
                      entry(
                        "correction",
                        "Correction requested and management response",
                      )}
                    {uncorrected &&
                      entry(
                        "escalation",
                        "Governance escalation, correction request and communication of proposed reporting",
                      )}
                    {d.outcome !== "Difference explained" &&
                      entry(
                        "response",
                        uncorrected
                          ? "Actions taken and assessment of reporting or withdrawal"
                          : issue
                            ? "How correction of the final version was verified"
                            : "Actions under relevant standards, reassessment and reporting implications",
                      )}
                    {uncorrected &&
                      entry(
                        "description",
                        "Report wording describing the uncorrected material misstatement",
                      )}
                  </>
                )}
              </section>
            </>
          )}
        </div>
      )}
      <section className="group">
        <h3>Reporting implications</h3>
        <p>
          {needsSection(p)
            ? "Include the Other Information section."
            : "No Other Information section under the current selections."}
        </p>
        {(["Qualified", "Adverse"].includes(p.opinion) || a.modification) &&
          note(
            "modification",
            "Effect of the modified opinion on the other information statement",
          )}
        {((p.opinion === "Qualified" && p.matter === "Evidence limitation") ||
          p.opinion === "Disclaimer" ||
          a.limitation) &&
          note(
            "limitation",
            "Report wording for any inability to conclude because of a scope limitation",
          )}
        {note(
          "conclusion",
          "Overall conclusion, remaining work and implications for reporting",
        )}
      </section>
      {page > 0 && source && pdf && (
        <dialog
          className="oiDialog"
          aria-label="Retained annual report"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show(0)}
        >
          <button onClick={() => show(0)}>Close PDF</button>
          <Preview source={source} page={page} />
        </dialog>
      )}
    </div>
  );
}
