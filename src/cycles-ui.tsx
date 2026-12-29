import { useState } from "react";
import { cycleFields, runCycle, standard, mapping } from "./cycle-map";
import { config, routineKey, cycles, type Routine } from "./cycles";
import { current, type Event } from "./core";
import { hash } from "./bytes";
import { sheet, download } from "./files";
import { paper } from "./pilot";
import type { Append } from "./audit";
export function CycleDesk({
  events,
  append,
  disabled,
}: {
  events: Event[];
  append: Append;
  disabled: boolean;
}) {
  const [map, configure] = useState(standard),
    [headings, headers] = useState<string[]>([]),
    [page, paginate] = useState(0),
    [query, search] = useState(""),
    [band, selectBand] = useState("");
  const [settings, set] = useState<Routine>({
    cycle: "Purchases",
    days: 30,
    threshold: "10000",
    asOf: "2026-06-30",
    next: "",
  });
  const [result, show] = useState<{
      analysis: ReturnType<typeof runCycle>;
      hash: string;
      source: string;
    }>(),
    [msg, say] = useState(""),
    [exceptions, filter] = useState(false),
    [busy, wait] = useState(false);
  const routines = [...current(events).heads.values()].flatMap((g) => {
    const v = config.safeParse(g[0].extensions?.[routineKey]);
    return g.length === 1 && v.success
      ? [
          {
            id: g[0].id,
            r: v.data,
            map:
              mapping.safeParse(g[0].extensions?.["org.openaudit.cycle-map"])
                .data ?? standard,
          },
        ]
      : [];
  });
  const due = routines.filter(
    (v) => v.r.next && v.r.next <= new Date().toISOString().slice(0, 10),
  );
  const a = result?.analysis;
  const visible =
    a?.rows.filter(
      (r) =>
        (!exceptions || r.flags.length) &&
        (!band || r.band === band) &&
        (r.reference + " " + r.party + " " + r.flags.join(" "))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    ) || [];
  return (
    <details className="group">
      <summary>Cycle testing · {due.length} reminders due</summary>
      <p>
        Upload one AUD listing with reference, party, stage, date, amount and
        sequence. The exact reference and party join the stages. Use positive
        amounts and ISO dates.
      </p>
      {routines.map(({ id, r, map }) => (
        <button
          className="doc"
          key={id}
          onClick={() => {
            set(r);
            configure(map);
            headers([]);
            show(undefined);
          }}
        >
          Reuse {r.cycle} · {r.asOf}
          {r.next && " · next " + r.next}
        </button>
      ))}
      <div className="oaRuleFields">
        <label>
          Business cycle
          <select
            value={settings.cycle}
            onChange={(e) =>
              set({ ...settings, cycle: e.target.value as Routine["cycle"] })
            }
          >
            {Object.keys(cycles).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Cutoff date
          <input
            type="date"
            value={settings.asOf}
            onChange={(e) => set({ ...settings, asOf: e.target.value })}
          />
        </label>
        <label>
          Ageing days
          <input
            type="number"
            value={settings.days}
            onChange={(e) => set({ ...settings, days: Number(e.target.value) })}
          />
        </label>
        <label>
          Upper band AUD
          <input
            value={settings.threshold}
            onChange={(e) => set({ ...settings, threshold: e.target.value })}
          />
        </label>
        <label>
          Remind on next visit after
          <input
            type="date"
            value={settings.next}
            onChange={(e) => set({ ...settings, next: e.target.value })}
          />
        </label>
      </div>
      <p>
        {cycles[settings.cycle].join(" → ")}
        {settings.cycle !== "Payroll" && " · Credit optional"}. Each stage uses
        one sequence across all parties.
      </p>
      <details>
        <summary>Transform columns and dates</summary>
        <p>
          Load headers, assign the six fields and choose how to normalise the
          join keys. Load the source again to apply this mapping.
        </p>
        <label>
          Read headings
          <input
            type="file"
            accept=".csv,.xlsx"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const names = (await sheet(f))[0]?.map((v) => v.trim()) || [];
                if (
                  names.length < 6 ||
                  names.length > 256 ||
                  names.some((n) => !n)
                )
                  throw Error("Supply between 6 and 256 labelled columns.");
                headers(names);
                configure({
                  ...map,
                  columns: cycleFields.map(
                    (k) => names.find((n) => n.toLowerCase() === k) || "",
                  ),
                });
                say("");
              } catch (err) {
                say(String(err));
              }
            }}
          />
        </label>
        <div className="oaRuleFields">
          {cycleFields.map((k, i) => (
            <label key={k}>
              Map {k}
              <select
                value={map.columns[i]}
                onChange={(e) =>
                  configure({
                    ...map,
                    columns: map.columns.map((v, j) =>
                      j === i ? e.target.value : v,
                    ),
                  })
                }
              >
                <option value="">Choose a column</option>
                {(headings.length ? headings : map.columns).map((v, j) => (
                  <option key={j}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Source date format
            <select
              value={map.date}
              onChange={(e) =>
                configure({
                  ...map,
                  date: e.target.value === "DMY" ? "DMY" : "ISO",
                })
              }
            >
              <option value="ISO">YYYY-MM-DD</option>
              <option value="DMY">DD/MM/YYYY</option>
            </select>
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={map.caseFold}
            onChange={(e) => configure({ ...map, caseFold: e.target.checked })}
          />
          Ignore case in reference and party
        </label>
        <button
          onClick={() => {
            configure(standard);
            headers([]);
          }}
        >
          Use standard columns
        </button>
      </details>
      <label>
        Run cycle CSV
        <input
          type="file"
          accept="text/csv"
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            wait(true);
            say("");
            show(undefined);
            try {
              const analysis = runCycle(await sheet(f), {
                version: 1,
                rules: settings,
                map,
              });
              paginate(0);
              search("");
              selectBand("");
              filter(false);
              show({
                analysis,
                source: f.name,
                hash: await hash(new Uint8Array(await f.arrayBuffer())),
              });
            } catch (err) {
              say(String(err));
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {msg && <p role="status">{msg}</p>}
      {a && result && (
        <>
          <p>
            {a.rules.cycle} · {a.rules.asOf} · {a.flagged} of {a.rows.length}{" "}
            groups flagged · {a.sequence.length} sequence issues. Re-upload to
            apply new rules.
          </p>
          <div className="oaRuleFields">
            <div>
              Net AUD <strong>{a.totals.net}</strong>
            </div>
            <div>
              Open AUD <strong>{a.totals.open}</strong>
            </div>
            <div>
              Overdue <strong>{a.totals.overdue}</strong>
            </div>
            <div>
              Upper band <strong>{a.totals.upper}</strong>
            </div>
          </div>
          <meter
            aria-label="Flagged groups"
            style={{ width: "100%" }}
            value={a.flagged}
            max={a.rows.length}
          />
          {a.sequence.length > 0 && (
            <details>
              <summary>Sequence exceptions · {a.sequence.length}</summary>
              <p>{a.sequence.join(" · ")}</p>
            </details>
          )}
          <div className="oaRuleFields">
            <label>
              Search cycle groups
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  paginate(0);
                }}
              />
            </label>
            <label>
              Amount band
              <select
                value={band}
                onChange={(e) => {
                  selectBand(e.target.value);
                  paginate(0);
                }}
              >
                <option value="">Both</option>
                <option>Upper</option>
                <option>Lower</option>
              </select>
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={exceptions}
              onChange={(e) => {
                filter(e.target.checked);
                paginate(0);
              }}
            />
            Show flagged groups
          </label>
          <div className="oaTable">
            <table>
              <thead>
                <tr>
                  {[
                    "Reference",
                    "Party",
                    "Lines",
                    "Net",
                    "Open",
                    "Days",
                    "Band",
                    "Findings",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.slice(page * 100, page * 100 + 100).map((r) => (
                  <tr key={r.lines[0]}>
                    {[
                      r.reference,
                      r.party,
                      r.lines.join(", "),
                      r.net,
                      r.open,
                      r.age ?? "—",
                      r.band,
                      r.flags.join(", "),
                    ].map((v, i) => (
                      <td key={i}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="oaTools">
            <button disabled={!page} onClick={() => paginate(page - 1)}>
              Earlier groups
            </button>
            <span role="status">
              {visible.length} matching · page {page + 1} of{" "}
              {Math.max(1, Math.ceil(visible.length / 100))}
            </span>
            <button
              disabled={(page + 1) * 100 >= visible.length}
              onClick={() => paginate(page + 1)}
            >
              More groups
            </button>
          </div>
          <details>
            <summary>Totals by party · first 100</summary>
            {a.parties.slice(0, 100).map((v) => (
              <p key={v.party}>
                {v.party} · {v.flagged} of {v.count} flagged · net {v.net} ·
                open {v.open}
              </p>
            ))}
          </details>
          <div className="oaTools">
            <button
              onClick={() =>
                download(
                  "Cycle-test.json",
                  new TextEncoder().encode(JSON.stringify(result, null, 2)),
                )
              }
            >
              Export cycle results
            </button>
            <button
              onClick={() =>
                download(
                  "Cycle-job.json",
                  new TextEncoder().encode(
                    JSON.stringify(
                      { version: 1, rules: a.rules, map: a.map },
                      null,
                      2,
                    ),
                  ),
                )
              }
            >
              Export local job
            </button>
            <button
              disabled={disabled}
              onClick={() =>
                append(
                  {
                    ...paper(
                      a.rules.cycle + " cycle",
                      JSON.stringify(a.rules) +
                        "\n" +
                        result.hash +
                        "\n" +
                        result.source,
                    ),
                    result:
                      a.flagged +
                      " flagged groups of " +
                      a.rows.length +
                      " · " +
                      a.sequence.length +
                      " sequence issues",
                  },
                  undefined,
                  [],
                  () => say("Routine saved as a draft in Workpapers."),
                  [],
                  { [routineKey]: a.rules, "org.openaudit.cycle-map": a.map },
                )
              }
            >
              Save routine draft
            </button>
          </div>
        </>
      )}
    </details>
  );
}
