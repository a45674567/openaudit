import { useState } from "react";
import { library, type Area } from "./methods";
import {
  decisions,
  departures,
  planDraft,
  programmeInfo,
  recommendations,
  scenarios,
  switches,
  type Profile,
} from "./programme";
import type { Append } from "./audit";
import type { Event } from "./core";
type Props = {
  actor: string;
  append: Append;
  disabled: boolean;
};
const factors = Object.keys(switches) as (keyof typeof switches)[];
export function Programme(props: Props) {
  const [area, set] = useState<Area>("Inventory");
  return (
    <details className="group programme">
      <summary>Tailor audit programme</summary>
      <p>
        AU-2 · Select a synthetic scenario and assess the factors that apply. A
        second auditor must approve the plan before workpapers can use it.
      </p>
      <label>
        Audit area
        <select value={area} onChange={(e) => set(e.target.value as Area)}>
          {Object.keys(library).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <Builder key={area} area={area} {...props} />
    </details>
  );
}
function Builder({ actor, append, disabled, area }: Props & { area: Area }) {
  const [answer, choose] = useState(""),
    [flags, set] = useState({
      significant: false,
      fraud: false,
      reliance: false,
      outsourced: false,
    }),
    [omitted, omit] = useState<Record<string, string>>({}),
    [status, say] = useState("");
  const profile: Profile = { area, exposure: answer === "Yes", ...flags };
  const rows = recommendations(profile);
  const exclude = rows.filter((r) => Object.hasOwn(omitted, r.key));
  function include(key: string) {
    const copy = { ...omitted };
    delete copy[key];
    omit(copy);
  }
  return (
    <form
      onChange={() => say("")}
      onSubmit={(e) => {
        e.preventDefault();
        const reason = String(
          new FormData(e.currentTarget).get("reason") ?? "",
        );
        try {
          const draft = planDraft(
            profile,
            Object.fromEntries(exclude.map((r) => [r.key, omitted[r.key]])),
            reason,
            actor,
          );
          void append(
            draft.payload,
            undefined,
            [],
            () =>
              say(
                "Draft created. Complete the assessment and independent review in Risks.",
              ),
            [],
            draft.extensions,
          );
        } catch (err) {
          say(String(err));
        }
      }}
    >
      <p>{scenarios[area].risk}</p>
      <label>
        {scenarios[area].question}
        <select
          name="exposure"
          required
          value={answer}
          onChange={(e) => {
            choose(e.target.value);
            include("exposure");
          }}
        >
          <option value="">Select an answer</option>
          <option>Yes</option>
          <option>No</option>
        </select>
      </label>
      <div className="riskGrid">
        {factors.map((k) => (
          <label className="check" key={k}>
            <input
              type="checkbox"
              checked={flags[k]}
              onChange={(e) => {
                set({ ...flags, [k]: e.target.checked });
                include(k);
              }}
            />
            {switches[k]}
          </label>
        ))}
      </div>
      <div className="heading">
        <h3>Proposed procedures</h3>
        <span role="status">
          {rows.length - exclude.length} included · {exclude.length} excluded
        </span>
      </div>
      {rows.map((r) => (
        <div className="proposal" key={r.key}>
          <label className="check">
            <input
              type="checkbox"
              name="step"
              value={r.key}
              checked={!Object.hasOwn(omitted, r.key)}
              onChange={(e) =>
                e.target.checked
                  ? include(r.key)
                  : omit({ ...omitted, [r.key]: "" })
              }
            />
            <span>
              <strong>{r.assertion}</strong> · {r.method}
              <br />
              {r.procedure}
              <small>{r.trigger}</small>
            </span>
          </label>
          {Object.hasOwn(omitted, r.key) && (
            <label>
              Reason for excluding this procedure
              <textarea
                name={"exclude-" + r.key}
                required
                maxLength={2000}
                value={omitted[r.key]}
                onChange={(e) => omit({ ...omitted, [r.key]: e.target.value })}
              />
            </label>
          )}
        </div>
      ))}
      <label>
        Tailoring and exclusion reasons
        <textarea
          required
          maxLength={5000}
          name="reason"
          placeholder="Explain how the selected procedures address the risk and any alternative work."
        />
      </label>
      <button
        disabled={disabled || exclude.length === rows.length}
        className="primary"
      >
        Create tailored risk draft
      </button>
      {status && <p role="status">{status}</p>}
    </form>
  );
}
export function ProgrammeRecord({ entry }: { entry: Event }) {
  const info = programmeInfo(entry);
  if (!info || entry.payload.kind !== "risk") return null;
  const { basis, change } = info,
    { profile } = basis;
  const applied = factors.filter((k) => profile[k]).map((k) => switches[k]);
  const choices = decisions(basis),
    omitted = choices.filter((c) => !c.step),
    updates = departures(entry.payload, basis);
  return (
    <section className="programmeRecord">
      <h3>{basis.version} · Original tailoring</h3>
      <p>
        {scenarios[profile.area].question}{" "}
        <b>{profile.exposure ? "Yes" : "No"}</b>
      </p>
      <p>Selected factors · {applied.join(", ") || "None"}</p>
      <p>{basis.reason}</p>
      <details>
        <summary>
          Original selections · {choices.length - omitted.length} included
        </summary>
        {choices
          .filter((c) => c.step)
          .map((c) => (
            <p key={c.key}>
              <b>{c.trigger}</b> · {c.assertion} · {c.method}
              <br />
              {c.procedure}
            </p>
          ))}
      </details>
      {omitted.map((c) => (
        <p key={c.key}>
          <b>Excluded · {c.assertion}</b> · {c.procedure}
          <br />
          Reason · {c.exclusion}
        </p>
      ))}
      {updates.length > 0 && (
        <>
          <h3>Changes from the original plan</h3>
          <ul>
            {updates.map((u, i) => (
              <li key={i}>{u}</li>
            ))}
          </ul>
          <p>{change || "Explain the changes before submission."}</p>
        </>
      )}
    </section>
  );
}
