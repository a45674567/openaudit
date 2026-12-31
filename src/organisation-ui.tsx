import {
  captionFields,
  flowFields,
  type GroupStatements,
} from "./group-statements";
import { classes } from "./reporting";
import { useState } from "react";
import { current, type Event } from "./core";
import { parseTrial } from "./balance";
import {
  calculateGroup,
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
function StatementPreview({
  report,
  periodEnd,
  reserve,
}: {
  report: GroupStatements;
  periodEnd: string;
  reserve: string;
}) {
  const statements = [...new Set(report.lines.map((l) => l.statement))];
  const [selected, select] = useState(statements[0]);
  const [period, choose] = useState<"prior" | "current">("current");
  const [caption, trace] = useState("");
  const last = report.columns.length - 1;
  const order = [last, ...report.columns.slice(0, last).map((_, i) => i)];
  const errors = report.checks.filter(
    (c) => c.current !== "0.00" || c.prior !== "0.00",
  );
  const sources = caption
    ? report.sources.filter((r) =>
        caption === "Translation movement"
          ? r.group === reserve
          : r.caption === caption,
      )
    : [];
  return (
    <section aria-label="Group statements" className="statementNote">
      <h3>Group statements · AUD · {periodEnd}</h3>
      {errors.length ? (
        <>
          <p role="alert">
            Resolve {errors.length} statement differences. Cash and equity
            checks show calculated less trial amounts. Opening checks show
            supplied less prior closing.
          </p>
          <Table data={errors} label="Statement differences" />
        </>
      ) : (
        <p role="status">
          All four statements reconcile across both periods. Verify
          classifications, cash flows and translation assumptions independently.
        </p>
      )}
      <div className="statementTitle groupSwitch">
        <label>
          Group statement
          <select
            aria-label="Group statement"
            value={selected}
            onChange={(e) => {
              select(e.target.value);
              trace("");
            }}
          >
            {statements.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Column period
          <select
            value={period}
            onChange={(e) => choose(e.target.value as typeof period)}
          >
            <option value="current">Current</option>
            <option value="prior">Prior</option>
          </select>
        </label>
      </div>
      <p>
        Consolidated equals the sum of translated components and eliminations.
        Select a caption to trace the signed trial amounts.
      </p>
      <div
        className="statementTable"
        tabIndex={0}
        role="region"
        aria-label="Statement columns"
      >
        <table aria-label={selected}>
          <thead>
            <tr>
              <th scope="col">Caption</th>
              {order.map((i) => (
                <th scope="col" key={i}>
                  {report.columns[i].entity}
                  <br />
                  <small>{report.columns[i].code}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.lines
              .filter((l) => l.statement === selected)
              .map((l) => (
                <tr
                  key={l.label}
                  className={
                    l.total
                      ? "subtotal"
                      : caption === l.caption
                        ? "selectedLine"
                        : ""
                  }
                >
                  <th scope="row">
                    {l.caption ? (
                      <button
                        type="button"
                        aria-pressed={l.caption === caption}
                        onClick={() =>
                          trace(l.caption === caption ? "" : l.label)
                        }
                      >
                        {l.label}
                      </button>
                    ) : (
                      l.label
                    )}
                  </th>
                  {order.map((i) => (
                    <td key={i}>{l.values[i][period]}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {caption && (
        <>
          <h3>{caption} · trial sources</h3>
          <p>
            Debit positive, credit negative. The translation reserve includes
            the period movement. Only its opening amount stays in the equity
            caption. The change is presented once in other comprehensive income.
          </p>
          {sources.length ? (
            <Table key={caption} data={sources} label="Statement sources" />
          ) : (
            <p>No translation reserve was generated.</p>
          )}
        </>
      )}
      <details>
        <summary>Cash and equity inputs by column</summary>
        <p>
          Signed AUD from the supplied schedule. GROUP is the sum of components
          and eliminations.
        </p>
        <Table label="Statement movements" data={report.movements} />
      </details>
      <details>
        <summary>Reconciliation checks and column codes</summary>
        <p>
          Check each component before relying on group totals. ELIM covers
          eliminations and GROUP uses the independent trial. Opening checks
          apply to the current period only.
        </p>
        <Table label="All statement checks" data={report.checks} />
      </details>
    </section>
  );
}
function Results({ data }: { data: Result }) {
  const { record, result: r } = data;
  const [view, select] = useState<(typeof views)[number]>(
    r.matches.some((m) => m.status !== "Cleared")
      ? "Intercompany"
      : r.comparison.some((m) => m.status !== "Agreed")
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
    <>
      {r.statements && (
        <StatementPreview
          periodEnd={record.period}
          report={r.statements}
          reserve={record.reserve}
        />
      )}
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
          {record.version === 2 &&
            [record.captions, record.flows].map((v, i) => (
              <p key={i}>
                {v.source} · SHA-256 {v.digest}
              </p>
            ))}
          <p>Listing SHA-256 · {record.digest}</p>
          {record.baseline && (
            <p>Comparison SHA-256 · {record.baseline.digest}</p>
          )}
        </details>
      </section>
    </>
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
                {v.version === 2 ? "Statements · " : ""}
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
            const mapping = f.get("captions") as File,
              flows = f.get("flows") as File;
            if (
              (mapping.name || flows.name) &&
              (!mapping.name || !flows.name || !compare)
            )
              throw Error(
                "For statements supply the independent group trial, caption map and movement schedule together.",
              );
            const schedules = mapping.name
              ? {
                  version: 2,
                  captions: await groupListing(mapping),
                  flows: await groupListing(flows),
                }
              : { version: 1 };
            const record = groupPreparation.parse({
              ...schedules,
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
            const result = calculateGroup(record);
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
          <details>
            <summary>Comparative statements (optional)</summary>
            <p>
              Use the eleven-column listing with declared counterparties and a
              separate group trial. Opening represents the prior period and
              closing represents the current period. Use pre-closing income and
              expense accounts.
            </p>
            <label>
              Group caption map
              <input type="file" name="captions" accept=".csv,.xlsx" />
            </label>
            <code>{captionFields.join(",")}</code>
            <p>
              Assign every group account once, including zero balances. Use
              Equity for the reserve. Sections include{" "}
              {classes.slice(1).join(", ")}.
            </p>
            <label>
              Cash and equity movements
              <input type="file" name="flows" accept=".csv,.xlsx" />
            </label>
            <code>{flowFields.join(",")}</code>
            <p>
              Enter prior and current rows for each entity and * for
              eliminations. Supply signed AUD flows and opening balances in
              presentation signs, including explicit zeros. Retain both source
              files separately.
            </p>
          </details>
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
              key={data.previous?.id ?? data.record.digest}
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
                  : data.result.statements
                    ? "Download group statements"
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
                          ...(record.version === 2
                            ? [
                                "Comparative statements · " +
                                  record.captions.source +
                                  " · SHA-256 " +
                                  record.captions.digest,
                                record.flows.source +
                                  " · SHA-256 " +
                                  record.flows.digest,
                                "Recheck statement classifications, translation movements and both periods of cash flows and equity.",
                              ]
                            : []),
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
