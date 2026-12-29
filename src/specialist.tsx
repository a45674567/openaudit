import { useState } from "react";
import { paper } from "./pilot";
import type { Append } from "./audit";
import { binderKey } from "./accounts";

const programmes = {
  SMSF: [
    "Separate financial and compliance scopes. Verify trustee status, deed and relevant period requirements.",
    "Reconcile contributions, investment ownership, valuations and pension calculations to independent evidence.",
    "Evaluate potential contraventions against current reporting requirements and document escalation.",
  ],
  "Review engagement": [
    "Confirm the applicable review framework, independence and limited assurance objective.",
    "Enquire about unusual movements. Perform analytical procedures and investigate contradictory evidence.",
    "Assess limitations and document the basis for a limited assurance conclusion.",
  ],
  "Agreed-upon procedures": [
    "Identify intended users, subject matter, agreed terms and objective criteria.",
    "Record procedures exactly as agreed, including selection criteria and exceptions.",
    "Report factual findings individually without an assurance conclusion.",
  ],
  "Internal audit": [
    "Define the audit universe, risk priorities, mandate and governance reporting line.",
    "Walk through the control and test operation against the approved criteria.",
    "Record each issue, owner, agreed action, due date and follow-up evidence.",
  ],
  Sustainability: [
    "Identify reporting boundary, criteria, subject matter and assurance level.",
    "Trace selected activity data to source records and reperform factor and unit conversions.",
    "Assess measurement uncertainty, exclusions and presentation against applicable criteria.",
  ],
};
export function Specialist({
  append,
  disabled,
}: {
  append: Append;
  disabled: boolean;
}) {
  const [name, choose] = useState<keyof typeof programmes>("SMSF"),
    [message, say] = useState("");
  return (
    <details className="group">
      <summary>Specialist programmes</summary>
      <p>
        Use an isolated synthetic engagement for each exercise. Create
        individual draft workpapers. Specialist reports and statutory forms
        require separate professional work.
      </p>
      <label>
        Practice area
        <select
          value={name}
          onChange={(e) => {
            choose(e.target.value as typeof name);
            say("");
          }}
        >
          {Object.keys(programmes).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {programmes[name].map((step, i) => (
        <button
          className="doc"
          disabled={disabled}
          key={step}
          onClick={() =>
            append(
              paper(name + " · " + (i + 1), step),
              undefined,
              [],
              () => say("Step " + (i + 1) + " added to Workpapers."),
              [],
              { [binderKey]: name },
            )
          }
        >
          Add step {i + 1} · {step}
        </button>
      ))}
      <p role="status">{message}</p>
    </details>
  );
}
