import { useState } from "react";
import type { Event } from "./core";
import type { Financial } from "./financial";
import { readWorkbook } from "./exchange";
import { inspectReview, reviewWorkbook } from "./balance-review";
import { download } from "./files";

type Preview = {
  events: Event[];
  digest: string;
  filename: string;
  review: ReturnType<typeof inspectReview>;
};
export function ExcelReview({
  events,
  sources,
}: {
  events: Event[];
  sources: Financial[];
}) {
  const [selected, choose] = useState(""),
    [preview, show] = useState<Preview>(),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const source = selected ? sources.find((s) => s.id === selected) : sources[0];
  const review = preview?.review;
  const target =
    review && sources.find((s) => s.basis.join(", ") === review.next);
  async function run(fn: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Unable to read the workbook.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="excelReview">
      <summary>Excel review and refresh</summary>
      <p>
        Start a macro-free review for one schedule. Edit only the blue notes
        column. After a source change, select the saved workbook to compare
        revisions and carry notes into a new copy.
      </p>
      <div className="reviewStart">
        <label>
          Reviewed schedule
          <select
            value={source?.id ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            {!source && (
              <option disabled value="">
                Select a reviewed schedule
              </option>
            )}
            {sources.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name} · {s.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={!source || busy}
          onClick={() =>
            source &&
            run(async () =>
              download(
                "Balance review.xlsx",
                await reviewWorkbook(events, source.id),
              ),
            )
          }
        >
          Start Excel review
        </button>
      </div>
      <label>
        Review workbook to refresh
        <input
          type="file"
          accept=".xlsx"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            show(undefined);
            warn("");
            if (f)
              void run(async () => {
                const { book, digest } = await readWorkbook(f);
                show({
                  events,
                  digest,
                  filename: f.name,
                  review: inspectReview(book, events),
                });
              });
          }}
        />
      </label>
      {busy && <p role="status">Preparing workbook…</p>}
      {error && <p role="alert">{error}</p>}
      {preview &&
        review &&
        (preview.events !== events || !target ? (
          <p role="status">The workspace changed. Select the file again.</p>
        ) : !review.stale ? (
          <p role="status">This review already matches the current schedule.</p>
        ) : (
          <section aria-label="Refresh preview">
            <h3>
              {preview.filename} · {target.name}
            </h3>
            <p role="status">
              Stale workbook · {review.changes.length} of {review.notes.size}{" "}
              accounts changed. Notes to carry forward ·{" "}
              {[...review.notes.values()].filter(Boolean).length}
            </p>
            {review.changes.length > 0 && (
              <div
                className="groupFigures"
                role="region"
                tabIndex={0}
                aria-label="Balance changes"
              >
                <table>
                  <thead>
                    <tr>
                      {[
                        "Account",
                        "Caption",
                        "Old AUD",
                        "New AUD",
                        "Old prior",
                        "New prior",
                        "Note",
                      ].map((h) => (
                        <th key={h} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {review.changes.map(({ before, after }) => (
                      <tr key={before[3]}>
                        <th scope="row">{before[3]}</th>
                        <td>
                          {before[4] !== after[4] ? before[4] + " → " : ""}
                          {after[4]}
                          {before[9] !== after[9] && (
                            <details>
                              <summary>Journal entries changed</summary>
                              <p>Previous · {before[9] || "None"}</p>
                              <p>Current · {after[9] || "None"}</p>
                            </details>
                          )}
                        </td>
                        <td>{before[7]}</td>
                        <td>{after[7]}</td>
                        <td>{before[8]}</td>
                        <td>{after[8]}</td>
                        <td>{review.notes.get(before[3]) || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <details>
              <summary>Source revisions and file digest</summary>
              <p>Previous · {review.basis}</p>
              <p>Current · {review.next}</p>
              <p>Input SHA-256 · {preview.digest}</p>
            </details>
            <p>
              Save to a new filename. Recheck the notes against the new
              balances. No results or approvals are imported.
            </p>
            <div className="oaTools">
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(async () =>
                    download(
                      "Refreshed review.xlsx",
                      await reviewWorkbook(events, target.id, review),
                    ),
                  )
                }
              >
                Save refreshed copy
              </button>
              <button disabled={busy} onClick={() => show(undefined)}>
                Cancel refresh
              </button>
            </div>
          </section>
        ))}
    </details>
  );
}
