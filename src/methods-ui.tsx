import { useState } from "react";
import { library, tailor, methodKey, type Area } from "./methods";
import type { Append } from "./audit";
import type { Event } from "./core";
type Props = {
  events: Event[];
  actor: string;
  append: Append;
  disabled: boolean;
};
export function Programme({ actor, append, disabled }: Props) {
  const [area, set] = useState<Area>("Inventory"),
    [outsourced, out] = useState(false),
    [status, say] = useState("");
  return (
    <details className="group">
      <summary>Tailor audit programme</summary>
      <p>
        AU-1 · Synthetic starter procedures. Confirm the assertions, assess
        fraud and document controls in Risks before submission for independent
        review.
      </p>
      <label>
        Audit area
        <select
          value={area}
          onChange={(e) => {
            set(e.target.value as Area);
            say("");
          }}
        >
          {Object.keys(library).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <form
        key={area}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            const { payload, selection } = tailor(
              area,
              f.getAll("step").map(Number),
              String(f.get("reason")),
              actor,
              f.has("significant"),
              outsourced,
            );
            append(
              payload,
              undefined,
              [],
              () =>
                say(
                  "Draft created. Complete the assessment and independent review in Risks.",
                ),
              [],
              { [methodKey]: selection },
            );
          } catch (e) {
            say(String(e));
          }
        }}
      >
        <label className="check">
          <input
            type="checkbox"
            name="significant"
            defaultChecked={area === "Inventory"}
          />
          Significant risk
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={outsourced}
            onChange={(e) => out(e.target.checked)}
          />
          Outsourced processing
        </label>
        {library[area].map(([a, p], i) => (
          <label key={p} className="check">
            <input type="checkbox" name="step" value={i} defaultChecked />
            {a} · {p}
          </label>
        ))}
        {outsourced && (
          <label className="check">
            <input
              type="checkbox"
              name="step"
              value={library[area].length}
              defaultChecked
            />
            Assess service controls
          </label>
        )}
        <label>
          Tailoring and exclusion reasons
          <textarea required maxLength={5000} name="reason" />
        </label>
        <button disabled={disabled} className="primary">
          Create tailored risk draft
        </button>
        {status && <p role="status">{status}</p>}
      </form>
    </details>
  );
}
