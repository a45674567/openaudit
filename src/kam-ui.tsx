import { useState, useRef } from "react";
import { Plus } from "lucide-react";
import { uuid } from "./core";
import {
  mandates,
  outcomes,
  newKam,
  newCandidate,
  crossReferences,
  suppressed,
  type Kam,
  type Candidate,
} from "./kam";
import type { Governance } from "./governance";
import type { Report } from "./reporting";

export function KeyMatters({
  p,
  governance: g,
  editing,
  update,
}: {
  p: Report;
  governance?: Governance;
  editing: boolean;
  update: (patch: Partial<Report>) => void;
}) {
  const [remove, confirm] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const k = p.kam;
  const delivered =
    g?.communications.filter((c) => c.audience === "Governance" && c.sent) ??
    [];
  if (!k)
    return (
      <section className="group">
        <h3>Key audit matters · ASA 701</h3>
        <p>
          Assess the matters communicated to those charged with governance that
          required significant auditor attention. Identify those of most
          significance to this period’s audit.
        </p>
        <p>
          {g?.listed
            ? "The reviewed governance register identifies a listed entity. Assess key audit matters before submitting."
            : "Consider listed entity status, legal requirements and voluntary reporting."}
        </p>
        {editing ? (
          <button
            className="primary"
            onClick={() => update({ kam: newKam(g?.listed) })}
          >
            Start assessment
          </button>
        ) : (
          <small>No ASA 701 assessment recorded in this revision.</small>
        )}
      </section>
    );
  function change(patch: Partial<Kam>) {
    update({ kam: { ...k!, ...patch } });
  }
  function text(
    name: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
    short = false,
  ) {
    if (!editing)
      return (
        <div className="kamNote">
          <small>{label}</small>
          {value || "—"}
        </div>
      );
    const props = {
      name,
      value,
      maxLength: short ? 240 : 4000,
      onChange: (
        e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>,
      ) => onChange(e.target.value),
    };
    return (
      <label>
        {label}
        {short ? <input {...props} /> : <textarea {...props} />}
      </label>
    );
  }
  function field(
    key: "basis" | "risks" | "judgements" | "events" | "conclusion" | "record",
    label: string,
  ) {
    return text("kam" + key, label, k![key], (v) => change({ [key]: v }));
  }
  function link(
    name: string,
    label: string,
    id: string | null,
    onChange: (v: string | null) => void,
  ) {
    const choices = delivered.map((c) => ({
      id: c.id,
      label: [c.sent, c.subject, c.recipient].join(" · "),
    }));
    const selected = choices.find((c) => c.id === id);
    return editing ? (
      <label>
        {label}
        <select
          name={name}
          value={id ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">Choose a governance communication</option>
          {choices.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </label>
    ) : (
      <div className="kamNote">
        <small>{label}</small>
        {selected?.label || "—"}
      </div>
    );
  }
  function entry(c: Candidate, i: number) {
    function patch(v: Partial<Candidate>) {
      change({
        candidates: k!.candidates.map((x) =>
          x.id === c.id ? { ...x, ...v } : x,
        ),
      });
    }
    function item(
      key:
        | "title"
        | "why"
        | "how"
        | "reasoning"
        | "restriction"
        | "attention"
        | "disclosure",
      label: string,
    ) {
      return text(
        "kam" + key + i,
        label,
        c[key],
        (v) => patch({ [key]: v }),
        key === "title",
      );
    }
    return (
      <section className="group kamEntry" key={c.id} tabIndex={-1}>
        <div className="heading">
          <h3>Matter {i + 1}</h3>
          <small>{c.outcome}</small>
        </div>
        {link("kamsource" + i, "Source communication", c.source, (source) =>
          patch({ source }),
        )}
        {item(
          "title",
          c.outcome === "Describe in report" ? "Report subheading" : "Matter",
        )}
        {item(
          "attention",
          "Nature and extent of auditor attention, including workpaper references",
        )}
        {editing && (
          <label>
            Decision
            <select
              name={"kamoutcome" + i}
              value={c.outcome}
              onChange={(e) =>
                patch({ outcome: e.target.value as Candidate["outcome"] })
              }
            >
              {outcomes.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        )}
        {item(
          "reasoning",
          "Why this was or was not among the most significant matters",
        )}
        {c.outcome === "Disclosure prohibited" &&
          item(
            "restriction",
            "Legal provision preventing public disclosure and its application",
          )}
        {c.outcome === "Exceptional omission" && (
          <>
            {editing ? (
              <label>
                Has the entity publicly disclosed information about this matter?
                <select
                  name={"kampublic" + i}
                  value={c.publicStatus}
                  onChange={(e) =>
                    patch({
                      publicStatus: e.target.value as Candidate["publicStatus"],
                    })
                  }
                >
                  {["Unknown", "Disclosed", "Not disclosed"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ) : (
              <p>Public disclosure · {c.publicStatus}</p>
            )}
            <small>
              Use only in extremely rare circumstances. Public disclosure by the
              entity rules out this exception.
            </small>
            {item(
              "restriction",
              "Why expected adverse consequences outweigh the public interest benefits",
            )}
          </>
        )}
        {c.outcome === "Describe in report" && (
          <>
            <h4>Report wording</h4>
            <small>
              Only the subheading, applicable disclosure reference and the two
              paragraphs below appear in the draft.
            </small>
            {editing && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={c.noDisclosure}
                  onChange={(e) =>
                    patch({ noDisclosure: e.target.checked, disclosure: "" })
                  }
                />
                No related disclosure
              </label>
            )}
            {item(
              "disclosure",
              c.noDisclosure
                ? "Internal reason no disclosure applies"
                : "Financial report note reference",
            )}
            {item("why", "Why the matter was significant")}
            {item("how", "How the audit addressed it")}
          </>
        )}
        {editing &&
          (remove === c.id ? (
            <div className="qActions">
              <button
                onClick={() => {
                  change({
                    candidates: k!.candidates.filter((x) => x.id !== c.id),
                  });
                  confirm("");
                }}
              >
                Confirm removal
              </button>
              <button onClick={() => confirm("")}>Keep matter</button>
            </div>
          ) : (
            <button onClick={() => confirm(c.id)}>Remove matter</button>
          ))}
      </section>
    );
  }
  const refs = crossReferences(p);
  const count = k.candidates.filter(
    (c) => c.outcome === "Describe in report",
  ).length;
  return (
    <div className="kam" ref={panel}>
      <section className="group">
        <div className="heading">
          <h3>Key audit matters · ASA 701</h3>
          <small>
            {suppressed(p)
              ? "Section omitted"
              : count + " to describe · " + refs.length + " cross-referenced"}
          </small>
        </div>
        {editing ? (
          <label>
            Reporting basis
            <select
              name="kammandate"
              value={k.mandate}
              onChange={(e) =>
                change({ mandate: e.target.value as Kam["mandate"] })
              }
            >
              {mandates.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ) : (
          <p>{k.mandate}</p>
        )}
        {field(
          "basis",
          "Reason for applying ASA 701 and any statutory requirement",
        )}
        {!suppressed(p) &&
          k.candidates.map((c, i) => (
            <button
              key={c.id}
              className="kamJump"
              onClick={() => {
                const target =
                  panel.current?.querySelectorAll<HTMLElement>(".kamEntry")[i];
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: "start" });
              }}
            >
              <strong>
                {i + 1} · {c.title || "Untitled"}
              </strong>
              <small>{c.outcome}</small>
            </button>
          ))}
        {p.opinion === "Disclaimer" && (
          <p>
            A disclaimer excludes the section unless law or regulation requires
            it. Verify any required wording separately.
          </p>
        )}
        {editing &&
          !g?.listed &&
          (remove === "all" ? (
            <div className="qActions">
              <button
                onClick={() => {
                  confirm("");
                  update({ kam: undefined });
                }}
              >
                Confirm removal of assessment
              </button>
              <button onClick={() => confirm("")}>Keep assessment</button>
            </div>
          ) : (
            <button onClick={() => confirm("all")}>Remove assessment</button>
          ))}
      </section>
      {suppressed(p) ? (
        <section className="group">
          {field(
            "conclusion",
            "Why this disclaimer precludes reporting key audit matters",
          )}
        </section>
      ) : (
        <>
          <section className="group">
            <h3>Significant auditor attention</h3>
            {g ? (
              <small>
                Governance revision · {p.governanceRevision?.slice(0, 8)} ·{" "}
                {delivered.length} communications
              </small>
            ) : (
              <p>
                Review Governance and refresh sources in Statements to link
                communications. You can save a draft in the meantime.
              </p>
            )}
            {field(
              "risks",
              "Higher assessed risks of material misstatement and significant risks",
            )}
            {field(
              "judgements",
              "Significant auditor and management judgements, including uncertain estimates",
            )}
            {field(
              "events",
              "Effect of significant events and transactions during the period",
            )}
          </section>
          {refs.length > 0 && (
            <section className="group">
              <h3>Reported separately</h3>
              <p>
                The draft refers to these sections automatically. Avoid
                repeating their matters in the descriptions.
              </p>
              {refs.map((v) => (
                <p key={v}>{v}</p>
              ))}
            </section>
          )}
          {k.candidates.map(entry)}
          {editing && (
            <button
              disabled={k.candidates.length >= 100}
              onClick={() =>
                change({ candidates: [...k.candidates, newCandidate(uuid())] })
              }
            >
              <Plus />
              Add matter
            </button>
          )}
          <section className="group">
            <h3>Final determination</h3>
            {field(
              "conclusion",
              count
                ? "Relative significance and final selection"
                : "Why there are no additional key audit matters to communicate",
            )}
            {link(
              "kamnotice",
              "Communication of the determination to governance",
              k.notice,
              (notice) => change({ notice }),
            )}
            {field(
              "record",
              "What was communicated, including any decision that there were no key audit matters",
            )}
          </section>
        </>
      )}
    </div>
  );
}
