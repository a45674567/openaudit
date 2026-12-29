import { useState } from "react";
import {
  library,
  tailor,
  methodKey,
  designSchema,
  designKey,
  renderDesign,
  type Area,
  type Design,
} from "./methods";
import type { Append } from "./audit";
import { current, type Event } from "./core";
import { financialSources } from "./financial";
import { binderKey } from "./accounts";
import { sourcesKey } from "./verification";
import { paper } from "./pilot";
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
const initial: Design = {
  title: "Inventory note",
  caption: "",
  condition: "Always",
  body: "{caption} · current AUD {current}, prior AUD {prior}, movement AUD {movement}.",
  local: "",
  version: 1,
};
export function Designer({ events, append, disabled }: Props) {
  const { heads, approved } = current(events),
    sources = financialSources(events);
  const versions = events.flatMap((e) => {
    const v = designSchema.safeParse(e.extensions?.[designKey]);
    return e.payload.kind === "paper" && v.success ? [{ e, d: v.data }] : [];
  });
  const [d, change] = useState<Design>(initial),
    [selected, select] = useState(""),
    [base, choose] = useState(""),
    [status, say] = useState("");
  const source = sources.find((s) => s.id === selected),
    old = versions.find((v) => v.e.id === base);
  const conflict =
    old &&
    (heads.get(old.e.target)?.length !== 1 ||
      heads.get(old.e.target)?.[0].id !== old.e.id);
  let preview = "",
    problem = "";
  try {
    preview = renderDesign(d, source);
  } catch (e) {
    problem = String(e);
  }
  return (
    <details className="group">
      <summary>Document designer</summary>
      <p>
        Insert fields with {"{caption}, {prior}, {current}, {movement}"}. Values
        are signed AUD. Each revision starts a fresh draft. Check local
        additions and prior edits before replacing a draft.
      </p>
      <label>
        Design history
        <select
          value={base}
          onChange={(e) => {
            const v = versions.find((v) => v.e.id === e.target.value);
            choose(e.target.value);
            change(v ? { ...v.d, version: v.d.version + 1 } : initial);
            select("");
            say("");
          }}
        >
          <option value="">New design</option>
          {versions.map(({ e, d }) => (
            <option key={e.id} value={e.id}>
              {d.title} · v{d.version} ·{" "}
              {approved.has(e.id) ? "Reviewed" : "Draft"} · {e.id.slice(0, 8)}
            </option>
          ))}
        </select>
      </label>
      {old?.e.payload.kind === "paper" && (
        <details>
          <summary>Previous workpaper text</summary>
          <p>{old.e.payload.procedure}</p>
        </details>
      )}
      <label>
        Document heading
        <input
          maxLength={150}
          value={d.title}
          onChange={(e) => change({ ...d, title: e.target.value })}
        />
      </label>
      <label>
        Linked lead schedule
        <select value={selected} onChange={(e) => select(e.target.value)}>
          <option value="">Unlinked</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.id.slice(0, 8)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Financial caption
        <select
          value={d.caption}
          onChange={(e) => change({ ...d, caption: e.target.value })}
        >
          <option value="">None</option>
          {source?.figures.map((f) => (
            <option key={f.caption}>{f.caption}</option>
          ))}
        </select>
      </label>
      <label>
        Include section
        <select
          value={d.condition}
          onChange={(e) =>
            change({ ...d, condition: e.target.value as Design["condition"] })
          }
        >
          {designSchema.shape.condition.options.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Template text
        <textarea
          maxLength={4000}
          value={d.body}
          onChange={(e) => change({ ...d, body: e.target.value })}
        />
      </label>
      <label>
        Local additions
        <textarea
          maxLength={2000}
          value={d.local}
          onChange={(e) => change({ ...d, local: e.target.value })}
        />
      </label>
      <p>{preview || problem}</p>
      {conflict && (
        <p>Historical or conflicting revision. Choose the current version.</p>
      )}
      <button
        disabled={!!problem || disabled || !!conflict}
        onClick={() =>
          append(
            paper(d.title, preview),
            old?.e.target,
            old ? [old.e.id] : [],
            () => {
              say("Draft saved to Workpapers.");
              choose("");
              change(initial);
              select("");
            },
            [],
            {
              [binderKey]: "Designed documents",
              [designKey]: d,
              ...(d.caption && source ? { [sourcesKey]: source.basis } : {}),
            },
          )
        }
      >
        Save designed draft
      </button>
      <p role="status">{status}</p>
    </details>
  );
}
