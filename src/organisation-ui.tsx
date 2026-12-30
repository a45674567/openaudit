import { useState } from "react";
import { current, type Event } from "./core";
import { parseTrial } from "./balance";
import {
  combineEntities,
  extendedColumns,
  groupPreparation,
  groupKey,
  reviewGroup,
  type GroupPreparation,
} from "./organisation";
import {
  groupListing,
  groupArchive,
  groupFiles,
  type Calculation,
} from "./group-transfer";
import { download } from "./files";
import { paper } from "./pilot";
import type { Append } from "./audit";
import { binderKey } from "./accounts";

type Result = {
  record: GroupPreparation;
  result: Calculation;
  previous?: Event;
};
const views = [
  "Trial balance",
  "Intercompany",
  "Reserve movements",
  "Group comparison",
  "Conversion detail",
] as const;
function Table({
  data,
  label,
}: {
  data: Record<string, string>[];
  label: string;
}) {
  const [page, set] = useState(0);
  const fields = Object.keys(data[0] ?? {});
  const size = 50;
  const pages = Math.ceil(data.length / size);
  return (
    <>
      {pages > 1 && (
        <div className="statementTitle">
          <button type="button" disabled={!page} onClick={() => set(page - 1)}>
            Previous
          </button>
          Page {page + 1} of {pages}
          <button
            type="button"
            disabled={page + 1 >= pages}
            onClick={() => set(page + 1)}
          >
            Next
          </button>
        </div>
      )}
      <div
        className="statementTable"
        tabIndex={0}
        role="region"
        aria-label={label}
      >
        <table>
          <thead>
            <tr>
              {fields.map((f) => (
                <th scope="col" key={f}>
                  {f
                    .replace(/([A-Z])/g, " $1")
                    .replace(/^./, (s) => s.toUpperCase())}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.slice(page * size, (page + 1) * size).map((r, i) => (
              <tr key={i}>
                {fields.map((f, j) =>
                  j === 0 ? (
                    <th scope="row" key={f}>
                      {r[f]}
                    </th>
                  ) : (
                    <td key={f}>{r[f]}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
function Results({ data }: { data: Result }) {
  const { record, result: r } = data;
  const [view, select] = useState<(typeof views)[number]>(
    r.matches.some((m) => m.status !== "Cleared")
      ? "Intercompany"
      : r.exceptions
        ? "Group comparison"
        : "Trial balance",
  );
  const [issues, filter] = useState(false);
  const table =
    view === "Trial balance"
      ? r.rows
      : view === "Reserve movements"
        ? r.translation
        : view === "Intercompany"
          ? r.matches
          : view === "Group comparison"
            ? r.comparison
            : r.detail;
  const rows = issues
    ? table.filter(
        (v) => "status" in v && !["Agreed", "Cleared"].includes(v.status),
      )
    : table;
  return (
    <section className="statementNote" aria-label="Group reconciliation">
      <h3>
        {r.components} components · {r.journals} elimination{" "}
        {r.journals === 1 ? "journal" : "journals"} · {r.rows.length} accounts
      </h3>
      <p>
        {record.period} · {record.source} · {record.rates}
      </p>
      <strong role="status">
        {r.exceptions} exceptions · {r.matches.length} intercompany accounts ·{" "}
        {record.baseline
          ? "Compared with " + record.baseline.source
          : "No independent group trial supplied"}
      </strong>
      <p>
        {r.declared
          ? "Scope covers declared counterparties. Check the listing for omissions."
          : "Counterparties inferred from journals. Untagged accounts without entries are outside this check."}
      </p>
      {r.exceptions > 0 && (
        <p role="alert">
          Investigate differences and rerun the corrected listing before using
          the consolidated trial.
        </p>
      )}
      <div className="statementTitle">
        <label>
          Reconciliation view
          <select
            value={view}
            onChange={(e) => {
              filter(false);
              select(e.target.value as typeof view);
            }}
          >
            {views.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {(view === "Intercompany" || view === "Group comparison") && (
          <label className="check">
            <input
              type="checkbox"
              checked={issues}
              onChange={(e) => filter(e.target.checked)}
            />
            Exceptions only
          </label>
        )}
      </div>
      {view === "Reserve movements" && (
        <p>
          Opening reserve less translated activity, rate effect and rounding
          equals closing reserve. All values use signed AUD.
        </p>
      )}
      {view === "Group comparison" && (
        <p>
          Differences are calculated balances less the supplied group trial,
          including missing zero accounts.
        </p>
      )}
      {view === "Conversion detail" && (
        <p>
          Local columns use the component currency. Remaining amounts are AUD.
          Rates are AUD per local unit.
        </p>
      )}
      {rows.length ? (
        <Table key={view + issues} label={view} data={rows} />
      ) : (
        <p>No rows in this view.</p>
      )}
      <details>
        <summary>Source fingerprints</summary>
        <p>Listing SHA-256 · {record.digest}</p>
        {record.baseline && (
          <p>Comparison SHA-256 · {record.baseline.digest}</p>
        )}
      </details>
    </section>
  );
}
export function Consolidation({
  events,
  append,
  disabled,
  start,
}: {
  events: Event[];
  append: Append;
  disabled: boolean;
  start?: (
    files: Awaited<ReturnType<typeof groupFiles>>,
    record: GroupPreparation,
  ) => void;
}) {
  const [data, set] = useState<Result>(),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const { heads, approved } = current(events);
  const stale =
    data?.previous &&
    (heads.get(data.previous.target)?.length !== 1 ||
      heads.get(data.previous.target)?.[0].id !== data.previous.id);
  const saved = [...heads.values()]
    .flat()
    .filter((e) => e.extensions?.[groupKey] !== undefined);
  async function run(fn: () => Promise<void>) {
    say("");
    wait(true);
    try {
      await fn();
    } catch (e) {
      say(e instanceof Error ? e.message : "Check the group files.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="group">
      <summary>Prepare group trial balance</summary>
      <p>
        Use signed balances, one currency per component and AUD per unit. Choose
        Closing, Average or Historical for source rows. Tag each intercompany
        account with the other entity. Use Elimination for balanced two-entity
        AUD journals. Retain the same entity, account and group mapping.
      </p>
      <code style={{ overflowWrap: "anywhere" }}>
        {extendedColumns.join(",")}
      </code>
      <p>
        Earlier ten-column files infer counterparties from the journal lines.
        Use an independent trial to check both periods. Keep the original files
        separately. Saving stores the parsed listings and rate assumptions in
        the engagement. Team workpapers sync to the configured firm server.
      </p>
      {saved.length > 0 && (
        <div className="oaTools">
          {saved.map((e) => {
            const v = groupPreparation.parse(e.extensions![groupKey]);
            return (
              <button
                key={e.id}
                type="button"
                disabled={busy || heads.get(e.target)?.length !== 1}
                onClick={() =>
                  void run(async () => {
                    set({ record: v, result: reviewGroup(v), previous: e });
                  })
                }
              >
                Replay {v.source} · {v.period} ·{" "}
                {heads.get(e.target)?.length !== 1
                  ? "Conflict · resolve in Workpapers"
                  : approved.has(e.id)
                    ? "Reviewed"
                    : "Draft"}
              </button>
            );
          })}
        </div>
      )}
      <form
        className="accountsEditor"
        onChange={() => {
          set(undefined);
          say("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          set(undefined);
          void run(async () => {
            const source = await groupListing(f.get("listing") as File);
            const file = f.get("comparison") as File;
            const compare = file.name ? await groupListing(file) : undefined;
            const record = groupPreparation.parse({
              version: 1,
              inputs: source.rows,
              source: source.source,
              digest: source.digest,
              reserve: String(f.get("reserve")).trim(),
              period: f.get("groupPeriod"),
              rates: f.get("rates"),
              baseline: compare
                ? { ...compare, rows: parseTrial(compare.rows) }
                : null,
            });
            const result = combineEntities(
              record.inputs,
              record.reserve,
              record.baseline?.rows,
            );
            set({ record, result });
          });
        }}
      >
        <fieldset disabled={busy || disabled} className="returnFiles">
          <legend>Consolidation sources</legend>
          <div className="disclosureColumns">
            <label>
              Group period end
              <input type="date" name="groupPeriod" required />
            </label>
            <label>
              Translation reserve account
              <input
                required
                name="reserve"
                defaultValue="3999"
                maxLength={80}
              />
            </label>
          </div>
          <label>
            Rate source and translation assumptions
            <input required name="rates" maxLength={1000} pattern=".*\S.*" />
          </label>
          <label>
            Component mapping and eliminations
            <input type="file" required name="listing" accept=".csv,.xlsx" />
          </label>
          <label>
            Independent group trial (optional)
            <input type="file" name="comparison" accept=".csv,.xlsx" />
          </label>
          <button type="submit">Calculate group balances</button>
        </fieldset>
      </form>
      {stale ? (
        <p role="alert">
          This workpaper changed. Resolve any competing versions and replay the
          current preparation.
        </p>
      ) : (
        data && (
          <div className="accountsEditor groupResult">
            <Results
              key={data.record.digest + data.record.baseline?.digest}
              data={data}
            />
            <div className="oaTools">
              <button
                type="button"
                disabled={busy || disabled}
                onClick={() =>
                  void run(async () => {
                    await download(
                      data.result.exceptions
                        ? "Group exceptions.zip"
                        : "Group trial.zip",
                      await groupArchive(data.record, data.result),
                    );
                  })
                }
              >
                {data.result.exceptions
                  ? "Download group exceptions"
                  : "Download consolidated trial"}
              </button>
              {!data.previous && (
                <button
                  type="button"
                  disabled={disabled || busy || !!data.result.exceptions}
                  onClick={() =>
                    void run(async () => {
                      const { record } = data,
                        r = reviewGroup(record);
                      const p = paper(
                        "Group translation and elimination review",
                        "Reperform exchange rates and inspect account mapping, reserve movements and reciprocal eliminations. Check untagged accounts and the independent group trial.",
                        "ASA 600",
                      );
                      p.result =
                        [
                          record.period +
                            " · " +
                            record.source +
                            " · SHA-256 " +
                            record.digest,
                          record.rates,
                          r.components +
                            " components · " +
                            r.journals +
                            " elimination journals · " +
                            r.matches.length +
                            " intercompany accounts",
                          r.declared
                            ? "Declared counterparties"
                            : "Inferred counterparties only",
                          record.baseline
                            ? "Agreed to " +
                              record.baseline.source +
                              " · " +
                              record.baseline.digest
                            : "No independent group trial supplied",
                          ...r.translation.map(
                            (t) =>
                              t.entity +
                              " · reserve " +
                              t.opening +
                              " to " +
                              t.closing,
                          ),
                        ]
                          .join("\n")
                          .slice(0, 9800) +
                        "\nSee Group translation and Intercompany balances in the evidence pack for the full reconciliation.";
                      await append(
                        p,
                        undefined,
                        [],
                        () => {
                          say("Group review draft saved.");
                          set(undefined);
                        },
                        [],
                        { [binderKey]: "Group", [groupKey]: record },
                      );
                    })
                  }
                >
                  Save group review draft
                </button>
              )}
              {start && (
                <button
                  type="button"
                  disabled={busy || disabled || !!data.result.exceptions}
                  onClick={() =>
                    void run(async () => {
                      start(await groupFiles(data.result), data.record);
                    })
                  }
                >
                  Start with prepared components
                </button>
              )}
            </div>
          </div>
        )
      )}
      <p role="status">{message}</p>
    </details>
  );
}
