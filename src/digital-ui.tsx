import { useState } from "react";
import { compareDigital } from "./digital-check";
import type { AccountBasis } from "./accounts-pack";
import { download } from "./files";

export function DigitalCheck({ basis }: { basis: AccountBasis }) {
  const [result, set] = useState<Awaited<ReturnType<typeof compareDigital>>>();
  const [error, say] = useState(""),
    [busy, wait] = useState(false);
  const rows = result?.rows.filter((r) => r.difference !== "0.00") ?? [];
  function clear() {
    set(undefined);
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
      <form
        onChange={clear}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const files = new FormData(e.currentTarget);
          clear();
          wait(true);
          try {
            set(
              await compareDigital(
                basis,
                files.get("schema") as File,
                files.get("instance") as File,
              ),
            );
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
          <button>{busy ? "Checking…" : "Compare digital facts"}</button>
        </fieldset>
      </form>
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
        </section>
      )}
    </details>
  );
}
