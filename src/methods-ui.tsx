import { hash } from "./bytes";
import { readEdition, triggers, type Edition } from "./methodology";
import { checkEdition } from "./programme";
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
  events: Event[];
  actor: string;
  append: Append;
  disabled: boolean;
};
const factors = Object.keys(switches) as (keyof typeof switches)[];
export function Programme(props: Props) {
  const [area, set] = useState<Area>("Inventory");
  const [edition, setEdition] = useState<Edition>(),
    [preview, show] = useState<{ file: Edition; digest: string }>(),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  function apply(file?: Edition) {
    if (file) {
      try {
        checkEdition(props.events, file);
      } catch (err) {
        warn(String(err));
        return;
      }
      set(file.area);
    }
    setEdition(file);
    show(undefined);
    warn("");
  }
  return (
    <details className="group programme">
      <summary>Tailor audit programme</summary>
      <p>
        AU-2 · Select a synthetic scenario and assess the factors that apply. A
        second auditor must approve the plan before workpapers can use it.
      </p>
      <details className="programmeRecord">
        <summary>Load firm methodology</summary>
        <p>
          Verify the source and SHA-256 with the firm. Using a file sets its
          audit area and resets unsaved answers. Firm rules supplement AU-2 and
          require separate engagement review.
        </p>
        <label>
          Methodology file
          <input
            type="file"
            accept=".json"
            disabled={busy || props.disabled}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              show(undefined);
              warn("");
              wait(true);
              try {
                const value = await readEdition(file);
                checkEdition(props.events, value);
                show({
                  file: value,
                  digest: await hash(new Uint8Array(await file.arrayBuffer())),
                });
              } catch (err) {
                warn(String(err));
              } finally {
                wait(false);
              }
            }}
          />
        </label>
        {preview && (
          <>
            <EditionSummary edition={preview.file} />
            <p>SHA-256 · {preview.digest}</p>
            <button
              type="button"
              className="primary"
              disabled={props.disabled}
              onClick={() => apply(preview.file)}
            >
              Use this edition
            </button>
            <button type="button" onClick={() => show(undefined)}>
              Cancel
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </details>
      {edition && (
        <div className="programmeRecord">
          <strong>
            {edition.title} · Edition {edition.edition}
          </strong>
          <button onClick={() => apply()}>Remove edition</button>
        </div>
      )}
      <label>
        Audit area
        <select
          disabled={!!edition}
          value={area}
          onChange={(e) => set(e.target.value as Area)}
        >
          {Object.keys(library).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <Builder
        key={area + (edition?.revision ?? "")}
        area={area}
        edition={edition}
        {...props}
      />
    </details>
  );
}
function EditionSummary({ edition }: { edition: Edition }) {
  return (
    <section>
      <h3>
        {edition.title} · Edition {edition.edition} · {edition.area}
      </h3>
      <small>Revision · {edition.revision}</small>
      {edition.period ? (
        <>
          <p>
            <b>{edition.period.label}</b> · {edition.period.start} to{" "}
            {edition.period.end}
          </p>
          <p>AUASB references · {edition.period.standards}</p>
        </>
      ) : (
        <p>Legacy edition · No period assessment recorded.</p>
      )}
      <ol>
        {edition.rules.map((r, i) => (
          <li key={i}>
            <strong>{triggers[r.when]}</strong> · {r.assertion} · {r.method}
            <p>{r.procedure}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
function Builder({
  actor,
  append,
  disabled,
  area,
  edition,
  events,
}: Props & { area: Area; edition?: Edition }) {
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
  const rows = recommendations(profile, edition);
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
        const data = new FormData(e.currentTarget);
        const reason = String(data.get("reason") ?? "");
        try {
          if (edition) checkEdition(events, edition);
          const review = edition?.period
            ? {
                start: String(data.get("start")),
                end: String(data.get("end")),
                note: String(data.get("periodNote")).trim(),
              }
            : undefined;
          if (
            edition?.period &&
            (review?.start !== edition.period.start ||
              review.end !== edition.period.end)
          )
            throw Error(
              "The engagement dates differ from the approved period. Check the dates or request another edition.",
            );
          const draft = planDraft(
            profile,
            Object.fromEntries(exclude.map((r) => [r.key, omitted[r.key]])),
            reason,
            actor,
            edition,
            review,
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
      {edition?.period && (
        <fieldset className="methodRule">
          <legend>Check period applicability</legend>
          <p>
            Approved for {edition.period.label} · {edition.period.start} to{" "}
            {edition.period.end}
          </p>
          <p>AUASB references · {edition.period.standards}</p>
          <p>
            Enter the dates from the engagement terms. Verify each compilation
            and any transition provisions independently.
          </p>
          <div className="riskGrid">
            <label>
              Engagement start date
              <input type="date" name="start" required />
            </label>
            <label>
              Engagement end date
              <input type="date" name="end" required />
            </label>
          </div>
          <label>
            Why this edition applies
            <textarea required name="periodNote" maxLength={1500} />
          </label>
        </fieldset>
      )}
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
      {basis.edition && (
        <details>
          <summary>
            {basis.edition.title} · Edition {basis.edition.edition} · All firm
            rules
          </summary>
          <EditionSummary edition={basis.edition} />
        </details>
      )}
      <p>
        {scenarios[profile.area].question}{" "}
        <b>{profile.exposure ? "Yes" : "No"}</b>
      </p>
      <p>Selected factors · {applied.join(", ") || "None"}</p>
      {basis.periodReview && (
        <p>
          <strong>Period assessment · {basis.edition?.period?.label}</strong>
          <br />
          {basis.periodReview.start} to {basis.periodReview.end} ·{" "}
          {basis.periodReview.note}
        </p>
      )}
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
