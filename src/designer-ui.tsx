import { useMemo, useState } from "react";
import { current, decimal, type Event } from "./core";
import { type Append } from "./audit";
import { financialSources, type Financial } from "./financial";
import { designKey, designSchema, renderDesign, type Design } from "./methods";
import {
  designDraft,
  designInfo,
  parseTemplate,
  templateFile,
  type Template,
} from "./designer";
import { download } from "./files";

const initial: Design = {
  title: "Inventory note",
  caption: "",
  condition: "Always",
  body: "{caption} · current AUD {current}, prior AUD {prior}, movement AUD {movement}.",
  local: "",
  version: 1,
};
const aud = (cents: string | null) =>
  cents === null ? "Missing" : decimal(BigInt(cents));
function Calculation({
  source,
  caption,
}: {
  source: Financial;
  caption: string;
}) {
  const figure = source.figures.find((f) => f.caption === caption);
  if (!figure) return null;
  const lines = source.rows.filter((r) => r.caption === caption);
  return (
    <details className="designTrace">
      <summary>Calculation sources · {caption}</summary>
      <div className="figures">
        <div>
          Current<strong>{aud(figure.current)}</strong>
        </div>
        <div>
          Prior<strong>{aud(figure.prior)}</strong>
        </div>
        <div>
          Movement
          <strong>
            {decimal(BigInt(figure.current) - BigInt(figure.prior))}
          </strong>
        </div>
      </div>
      <p>
        Signed AUD. Current is the closing balance plus posted adjustments.
        Movement is current less prior.
      </p>
      <div
        className="groupFigures"
        tabIndex={0}
        role="region"
        aria-label="Source accounts"
      >
        <table>
          <thead>
            <tr>
              {["Account", "Closing", "Adjustment", "Current", "Prior"].map(
                (h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {lines.map((r) => (
              <tr key={r.account}>
                <th scope="row">{r.account}</th>
                <td>{aud(r.original)}</td>
                <td>{aud(r.change)}</td>
                <td>{aud(r.closing)}</td>
                <td>{aud(r.prior)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lines
        .filter((r) => r.entries.length)
        .map((r) => (
          <p key={r.account}>
            Account {r.account} · Journal entries {r.entries.join(", ")}
          </p>
        ))}
      <p>
        Balance file · {source.name}
        <br />
        SHA-256 · {source.hash}
        <br />
        Comparative source · {source.comparative}
      </p>
      {source.basis.map((id, i) => (
        <p key={id}>
          <strong>
            {["Trial balance", "Lead schedule", "Adjustment register"][i]}
          </strong>{" "}
          · {id}
          {source.reviews
            .filter((r) => r.source === id)
            .map((r, j) => (
              <span key={j}>
                <br />
                Reviewed by {r.by} · {r.at}
              </span>
            ))}
        </p>
      ))}
    </details>
  );
}
function History({
  entry,
  events,
  info,
}: {
  entry: Event;
  events: Event[];
  info: ReturnType<typeof designInfo>;
}) {
  return (
    <>
      <p>
        Design v{info.d.version} · Template edition{" "}
        {info.c?.edition ?? info.d.version} · {entry.by} · {entry.at}
      </p>
      {info.c?.reason && <p>Change · {info.c.reason}</p>}
      {events
        .filter(
          (e) => e.payload.kind === "review" && e.payload.revision === entry.id,
        )
        .map((e) => (
          <p key={e.id}>
            Reviewed by {e.by} · {e.at}
          </p>
        ))}
      {info.source && (
        <Calculation source={info.source} caption={info.d.caption} />
      )}
    </>
  );
}
export function SavedDesign({
  entry,
  events,
}: {
  entry: Event;
  events: Event[];
}) {
  if (!entry.extensions?.[designKey]) return null;
  try {
    const info = designInfo(events, entry);
    return (
      <details className="savedDesign" key={entry.id}>
        <summary>Saved design and calculation sources</summary>
        <History entry={entry} events={events} info={info} />
        {(info.manual || info.appended) && (
          <p>
            This workpaper contains local edits. Compare the procedure with the
            original calculation below.
          </p>
        )}
        <strong>Generated text</strong>
        <p>{info.generated}</p>
        <p>
          Use Planning → Document designer to revise the template or refresh a
          changed source.
        </p>
      </details>
    );
  } catch {
    return (
      <p role="alert">
        Unable to reconstruct this design. Check the saved source revisions.
      </p>
    );
  }
}

export function Designer({
  events,
  append,
  disabled,
}: {
  events: Event[];
  append: Append;
  disabled: boolean;
}) {
  const { heads, approved } = current(events);
  const versions = events
    .filter((e) => e.payload.kind === "paper" && e.extensions?.[designKey])
    .toReversed();
  const [base, choose] = useState("");
  const [saved, report] = useState(false);
  const old = versions.find((e) => e.id === base);
  const active = (e: Event) =>
    heads.get(e.target)?.length === 1 && heads.get(e.target)?.[0].id === e.id;
  return (
    <details className="group designer">
      <summary>Document designer</summary>
      <label>
        Design history
        <select
          value={base}
          onChange={(e) => {
            report(false);
            choose(e.target.value);
          }}
        >
          <option value="">New design</option>
          {versions.map((e) => {
            const parsed = designSchema.safeParse(e.extensions?.[designKey]);
            return (
              e.payload.kind === "paper" &&
              parsed.success && (
                <option key={e.id} value={e.id}>
                  {e.payload.title} · v{parsed.data.version} ·{" "}
                  {approved.has(e.id)
                    ? "Reviewed"
                    : e.payload.ready
                      ? "Submitted"
                      : "Draft"}{" "}
                  · {active(e) ? "Current" : "History"} · {e.id.slice(0, 8)}
                </option>
              )
            );
          })}
        </select>
      </label>
      {saved && <p role="status">Draft saved to Workpapers.</p>}
      {base && !old ? (
        <p role="alert">Reopen the current design.</p>
      ) : (
        <Editor
          key={base}
          {...{ events, append, disabled, old }}
          currentVersion={!old || active(old)}
          onSaved={() => {
            choose("");
            report(true);
          }}
        />
      )}
    </details>
  );
}
type Props = {
  events: Event[];
  append: Append;
  disabled: boolean;
  old?: Event;
  currentVersion: boolean;
  onSaved: () => void;
};
function Editor(props: Props) {
  let info;
  try {
    info = props.old ? designInfo(props.events, props.old) : undefined;
  } catch {
    return (
      <p role="alert">
        Cannot replay this design. Check its source and workpaper history.
      </p>
    );
  }
  return <Draft {...props} info={info} />;
}

function Draft({
  events,
  append,
  disabled,
  old,
  currentVersion,
  onSaved,
  info,
}: Props & { info?: ReturnType<typeof designInfo> }) {
  const sources = useMemo(() => financialSources(events), [events]);
  const [d, change] = useState<Design>(info?.next ?? initial),
    [selected, select] = useState(info?.source?.basis.join("/") ?? ""),
    [reason, explain] = useState(""),
    [manual, confirmManual] = useState(false),
    [incoming, stage] = useState<Template>(),
    [status, say] = useState(""),
    [loading, busy] = useState(false);
  const source = sources.find((s) => s.basis.join("/") === selected);
  const prior = old?.payload.kind === "paper" ? old.payload : undefined;
  const proposed = incoming
    ? { ...d, body: incoming.body, condition: incoming.condition }
    : d;
  let preview = "",
    problem = "";
  try {
    preview = renderDesign(proposed, source);
  } catch {
    problem =
      "Enter a heading and template. Use only the four supported fields and choose a reviewed financial caption for calculations or conditions.";
  }
  const needsAction = !!(info?.manual && !manual) || !!(old && !reason.trim());
  async function load(file: File) {
    busy(true);
    say("");
    stage(undefined);
    try {
      if (file.size > 32768) throw Error("Template exceeds 32 KB.");
      stage(parseTemplate(await file.text(), old));
      confirmManual(false);
    } catch (e) {
      say(String(e));
    } finally {
      busy(false);
    }
  }
  async function share() {
    if (!old) return;
    try {
      const file = templateFile(events, old);
      await download(
        "OpenAudit-template-" + file.edition + ".json",
        new TextEncoder().encode(JSON.stringify(file, null, 2)),
      );
    } catch (e) {
      say(String(e));
    }
  }
  function save() {
    try {
      const next = designDraft(
        events,
        d,
        selected,
        old,
        reason,
        incoming,
        manual,
      );
      append(
        next.payload,
        next.target,
        next.parents,
        () => {
          onSaved();
          change(initial);
          stage(undefined);
          select("");
          say("");
        },
        [],
        next.extensions,
      );
    } catch (e) {
      say(String(e));
    }
  }
  return (
    <>
      {old && info && prior && (
        <>
          <History entry={old} events={events} info={info} />
          <details open={!currentVersion || info.manual}>
            <summary>Previous workpaper text</summary>
            <p>{prior.procedure}</p>
          </details>
        </>
      )}
      {!currentVersion ? (
        <p role="status">
          Historical or conflicting revision. Choose the current version or
          reconcile competing revisions in Workpapers.
        </p>
      ) : prior?.response ? (
        <p role="status">
          This procedure is controlled by the risk programme. Review the link in
          Workpapers before changing it.
        </p>
      ) : (
        <>
          <details className="designExchange">
            <summary>Reuse a template</summary>
            <p>
              Import a JSON template as a draft or preview a newer edition of
              the same series. Only the template text and condition are shared
              with the series and edition numbers. Check the text before
              sharing.
            </p>
            <label>
              Load template file
              <input
                type="file"
                accept=".json"
                disabled={loading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void load(f);
                }}
              />
            </label>
            {old && (
              <button
                type="button"
                disabled={!current(events).approved.has(old.id)}
                onClick={share}
              >
                Export reviewed template
              </button>
            )}
          </details>
          {incoming && (
            <div className="designCompare">
              <strong>
                Incoming edition {incoming.edition} · {incoming.condition}
              </strong>
              {old && <p>Previous condition · {d.condition}</p>}
              <p>{incoming.body}</p>
              <button
                type="button"
                onClick={() => {
                  stage(undefined);
                  confirmManual(false);
                }}
              >
                Cancel template update
              </button>
            </div>
          )}
          <div className="designFields">
            <label>
              Document heading
              <input
                maxLength={150}
                value={d.title}
                onChange={(e) => change({ ...d, title: e.target.value })}
              />
            </label>
            <label>
              Include section
              <select
                disabled={!!incoming}
                value={proposed.condition}
                onChange={(e) =>
                  change({
                    ...d,
                    condition: e.target.value as Design["condition"],
                  })
                }
              >
                {designSchema.shape.condition.options.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Linked lead schedule
              <select
                value={selected}
                onChange={(e) => {
                  select(e.target.value);
                  change({ ...d, caption: "" });
                  confirmManual(false);
                }}
              >
                <option value="">Unlinked</option>
                {selected && !source && (
                  <option disabled value={selected}>
                    Source changed · select again
                  </option>
                )}
                {sources.map((s) => (
                  <option key={s.id} value={s.basis.join("/")}>
                    {s.name} · {s.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Financial caption
              <select
                value={d.caption}
                onChange={(e) => {
                  change({ ...d, caption: e.target.value });
                  confirmManual(false);
                }}
              >
                <option value="">None</option>
                {selected && !source && d.caption && (
                  <option disabled>{d.caption}</option>
                )}
                {source?.figures.map((f) => (
                  <option key={f.caption}>{f.caption}</option>
                ))}
              </select>
            </label>
          </div>
          {selected && !source && (
            <p role="alert">
              The saved financial revisions are no longer current. Review the
              new schedule and explicitly select the caption again.
            </p>
          )}
          <p>
            Use {"{caption}, {prior}, {current}, {movement}"} in template text.
            Local additions remain literal.
          </p>
          <label>
            {incoming ? "Current template text" : "Template text"}
            <textarea
              readOnly={!!incoming}
              maxLength={4000}
              value={d.body}
              onChange={(e) => {
                confirmManual(false);
                change({ ...d, body: e.target.value });
              }}
            />
          </label>
          {info?.appended && (
            <p>
              Appended workpaper text has been carried into local additions.
            </p>
          )}
          {info?.manual && (
            <p role="alert">
              The procedure was edited in Workpapers. Compare the previous
              wording and copy any changes you want to keep into local
              additions.
            </p>
          )}
          <label>
            Local additions
            <textarea
              maxLength={2000}
              value={d.local}
              onChange={(e) => {
                change({ ...d, local: e.target.value });
                confirmManual(false);
              }}
            />
          </label>
          <section aria-label="Design preview" className="designCompare">
            <strong>Draft preview · v{d.version}</strong>
            <p>{preview || problem}</p>
            {source && d.caption && (
              <Calculation source={source} caption={d.caption} />
            )}
          </section>
          {info?.manual && (
            <label className="check">
              <input
                type="checkbox"
                checked={manual}
                onChange={(e) => confirmManual(e.target.checked)}
              />
              I reconciled the edited procedure with the preview.
            </label>
          )}
          {old && (
            <>
              <p>
                Workpaper fields, evidence and results carry forward for
                rechecking. Prior approvals stay with the previous revision.
              </p>
              <label>
                Reason for update
                <textarea
                  required
                  maxLength={1500}
                  value={reason}
                  onChange={(e) => explain(e.target.value)}
                />
              </label>
            </>
          )}
          <button
            type="button"
            className="primary"
            disabled={
              disabled ||
              !!problem ||
              loading ||
              needsAction ||
              !!(selected && !source)
            }
            onClick={save}
          >
            Save designed draft
          </button>
        </>
      )}
      <p role="status">{status}</p>
    </>
  );
}
