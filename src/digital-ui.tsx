import { useState } from "react";
import { compareDigital } from "./digital-check";
import type { AccountBasis } from "./accounts-pack";
import { download } from "./files";

import {
  digitalKey,
  digitalReview,
  digitalRecord,
  followUp,
  openFacts,
  previousDifferences,
  digitalPaper,
  type DigitalReview,
} from "./digital-review";
import { current, type Event } from "./core";
import type { Append } from "./audit";
import { binderKey } from "./accounts";
import { sourcesKey } from "./verification";

function changes(record: DigitalReview) {
  return record.rows.filter((r) => r.difference !== "0.00");
}
function ComparisonNotes({
  record,
  prior,
  edit,
}: {
  record: DigitalReview;
  prior?: Event;
  edit?: (index: number, value: string) => void;
}) {
  const noLonger = previousDifferences(record, prior);
  const restart = prior && digitalRecord(prior)?.report !== record.report;
  return (
    <>
      <p>
        {openFacts(record).length} open · {noLonger.length} no longer seen
      </p>
      {restart && (
        <p role="alert">
          The report changed. Assess all differences again. Earlier findings
          remain in history.
        </p>
      )}
      {changes(record).length > 0 && (
        <ol className="returnList">
          {record.rows.map((r, i) =>
            r.difference === "0.00" ? null : (
              <li key={r.concept + r.context}>
                <strong>
                  {r.label} · {r.period} · {r.concept}
                </strong>
                <p>
                  {r.statement} · Reviewed {r.expected} · Returned {r.observed}{" "}
                  · Difference {r.difference} AUD
                </p>
                {edit ? (
                  <label>
                    Explanation for {r.concept} · {r.period}
                    <textarea
                      rows={2}
                      maxLength={500}
                      placeholder="Leave blank to keep open"
                      value={r.explanation}
                      onChange={(e) => edit(i, e.target.value)}
                    />
                  </label>
                ) : (
                  <p>{r.explanation || "Open"}</p>
                )}
              </li>
            ),
          )}
        </ol>
      )}
      {!!noLonger.length && (
        <details>
          <summary>Previous differences no longer seen</summary>
          <p>Confirm the cause of each change separately.</p>
          {noLonger.map((r) => (
            <p key={r.concept + r.context}>
              {r.label} · {r.period} · {r.difference} AUD ·{" "}
              {r.explanation || "Previously open"}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
export function DigitalHistory({
  events,
  report,
}: {
  events: Event[];
  report?: string;
}) {
  const { heads, approved } = current(events);
  const lookup = new Map(events.map((e) => [e.id, e]));
  return (
    <>
      {[...heads.values()].flat().map((e) => {
        const r = digitalRecord(e);
        if (!r) return null;
        const status =
          heads.get(e.target)?.length !== 1
            ? "Conflict"
            : report !== r.report
              ? "Reassess"
              : openFacts(r).length
                ? "Open"
                : approved.has(e.id)
                  ? "Reviewed revision"
                  : e.payload.kind === "paper" && e.payload.ready
                    ? "Awaiting review"
                    : "Draft";
        return (
          <details key={e.id} className="accountsEditor">
            <summary>
              Saved XBRL · {status} · {r.file} · {e.id.slice(0, 8)}
            </summary>
            <p>
              {r.rows.length} facts · Checked by {r.checkedBy} ·{" "}
              {e.at.slice(0, 10)}
            </p>
            <ComparisonNotes
              record={r}
              prior={r.previous ? lookup.get(r.previous) : undefined}
            />
            <details>
              <summary>File fingerprints</summary>
              <p>Report · {r.report}</p>
              <p>Instance SHA-256 · {r.instanceHash}</p>
              <p>Training schema SHA-256 · {r.taxonomyHash}</p>
            </details>
          </details>
        );
      })}
    </>
  );
}
type Props = {
  basis: AccountBasis;
  events: Event[];
  actor: string;
  disabled: boolean;
  append: Append;
};
export function DigitalCheck({
  basis,
  events,
  actor,
  disabled,
  append,
}: Props) {
  const [result, set] = useState<Awaited<ReturnType<typeof compareDigital>>>();
  const [error, say] = useState(""),
    [busy, wait] = useState(false);
  const [draft, setDraft] = useState<{
    record: DigitalReview;
    base: string;
    prior?: Event;
  }>();
  const [message, notify] = useState("");
  const { heads } = current(events);
  const priorChecks = [...heads.values()]
    .flat()
    .filter((e) => e.extensions?.[digitalKey] !== undefined);
  const base = JSON.stringify([actor, ...events.map((e) => e.id).sort()]);
  const stale = draft && draft.base !== base;
  const rows = result?.rows.filter((r) => r.difference !== "0.00") ?? [];
  function clear() {
    set(undefined);
    setDraft(undefined);
    notify("");
    say("");
  }
  return (
    <details className="group">
      <summary>Check returned XBRL</summary>
      <p>
        Choose both files from the synthetic accounts export. Compare all
        current and prior AUD amounts to the reviewed statements for{" "}
        {basis.period}. The check requires the original training schema and
        structure. It runs locally and cannot validate a statutory filing.
      </p>
      <DigitalHistory events={events} report={basis.report} />
      <form
        onChange={clear}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const files = new FormData(e.currentTarget);
          clear();
          wait(true);
          try {
            const file = files.get("instance") as File;
            const compared = await compareDigital(
              basis,
              files.get("schema") as File,
              file,
            );
            set(compared);
            if (disabled) return;
            const prior =
              priorChecks.length < 2
                ? priorChecks[0]
                : priorChecks.find((e) => e.id === files.get("prior"));
            if (priorChecks.length > 1 && !prior)
              throw Error(
                "Choose the prior digital workpaper before saving a retest.",
              );
            if (prior && heads.get(prior.target)?.length !== 1)
              throw Error(
                "Resolve competing versions in Workpapers before saving a retest.",
              );
            if (compared.rows.length > 2000)
              throw Error(
                "Download the comparison separately. A workpaper can hold up to 2,000 facts.",
              );
            setDraft({
              record: followUp(compared, file.name, actor, prior),
              base,
              prior,
            });
          } catch (err) {
            say(err instanceof Error ? err.message : String(err));
          } finally {
            wait(false);
          }
        }}
      >
        <fieldset className="returnFiles" disabled={busy}>
          <label>
            Training schema
            <input required type="file" name="schema" accept=".xsd" />
          </label>
          <label>
            Returned XBRL
            <input required type="file" name="instance" accept=".xbrl,.xml" />
          </label>
          {priorChecks.length > 1 && !disabled && (
            <label>
              Prior digital workpaper
              <select name="prior">
                <option value="">Select a revision</option>
                {priorChecks.map((e) => (
                  <option value={e.id} key={e.id}>
                    {digitalRecord(e)?.file} · {e.by} · {e.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button>{busy ? "Checking…" : "Compare digital facts"}</button>
        </fieldset>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {result && (
        <section aria-label="Digital comparison">
          <p role="status">
            {result.rows.length} facts checked · {rows.length}{" "}
            {rows.length === 1 ? "difference" : "differences"} · AUD
          </p>
          {rows.length > 0 && (
            <>
              <p>
                Difference is returned less reviewed. Investigate the source
                before amending the draft. Showing {Math.min(rows.length, 50)}{" "}
                of {rows.length}.
              </p>
              <div
                className="oaTable digitalFacts"
                tabIndex={0}
                role="region"
                aria-label="Changed digital facts"
              >
                <table>
                  <thead>
                    <tr>
                      {[
                        "Statement line",
                        "Period",
                        "Reviewed",
                        "Returned",
                        "Difference",
                      ].map((h) => (
                        <th scope="col" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 50).map((r) => (
                      <tr key={r.concept + r.context}>
                        <th scope="row">
                          {r.label}
                          <br />
                          <small>
                            {r.statement} · {r.concept}
                          </small>
                        </th>
                        <td>{r.period}</td>
                        <td>{r.expected}</td>
                        <td>{r.observed}</td>
                        <td>{r.difference}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p>
            The comparison file includes every fact, the report revision and
            both file fingerprints. It stays outside the engagement.
          </p>
          <button
            onClick={() =>
              void download(
                "Digital comparison.json",
                new TextEncoder().encode(JSON.stringify(result, null, 2)),
              ).catch((e) => say(String(e)))
            }
          >
            Download digital comparison
          </button>
          {draft && !disabled && (
            <div className="accountsEditor digitalFollowUp">
              <h3>Follow up in Workpapers</h3>
              <p>
                Save a draft to retain the comparison and file fingerprints.
                Keep both original files separately. Explain all differences
                before submitting for independent review.
              </p>
              <ComparisonNotes
                record={draft.record}
                prior={draft.prior}
                edit={(i, value) =>
                  setDraft({
                    ...draft,
                    record: {
                      ...draft.record,
                      rows: draft.record.rows.map((r, j) =>
                        i === j ? { ...r, explanation: value } : r,
                      ),
                    },
                  })
                }
              />
              {stale && (
                <p role="alert">
                  The engagement changed. Compare the files again before saving.
                </p>
              )}
              <button
                className="primary"
                disabled={stale || busy}
                onClick={async () => {
                  if (busy || stale) return;
                  wait(true);
                  try {
                    const record = digitalReview.parse(draft.record);
                    await append(
                      digitalPaper(record),
                      draft.prior?.target,
                      draft.prior ? [draft.prior.id] : [],
                      () => {
                        clear();
                        notify(
                          "Digital comparison saved in Workpapers. Complete the conclusion and submit for independent review.",
                        );
                      },
                      [],
                      {
                        [digitalKey]: record,
                        [binderKey]: "Reporting",
                        [sourcesKey]: basis.source,
                      },
                    );
                  } catch (err) {
                    say(String(err));
                  } finally {
                    wait(false);
                  }
                }}
              >
                Save digital workpaper
              </button>
            </div>
          )}
        </section>
      )}
    </details>
  );
}
