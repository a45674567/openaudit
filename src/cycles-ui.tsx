import { useState } from "react";
import {
  ageLabel,
  cycleFields,
  jobKey,
  jobSchema,
  standard,
  type Mapping,
  type Job,
} from "./cycle-map";
import { routineKey, cycles, type Routine } from "./cycles";
import { current, type Event } from "./core";
import { runFiles, type CycleRun } from "./cycle-run";
import { FollowUp, Parties, Records } from "./cycle-follow-up";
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
    [second, setSecond] = useState<Mapping | null>(null),
    [file, attach] = useState<File>(),
    [epoch, reset] = useState(0),
    [legacy, keepLegacy] = useState(true),
    [size, setSize] = useState(0),
    [seed, setSeed] = useState(""),
    [interval, repeat] = useState(0),
    [age, setAge] = useState(""),
    [trace, inspect] = useState<number>(),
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
  const [result, show] = useState<
      CycleRun & { source: string; secondSource: string | null }
    >(),
    [msg, say] = useState(""),
    [exceptions, filter] = useState(false),
    [busy, wait] = useState(false);
  const routines = [...current(events).heads.values()].flatMap((g) => {
    const ext = g[0].extensions;
    if (g.length !== 1 || !ext?.[routineKey]) return [];
    const v = jobSchema.safeParse(
      ext[jobKey] ?? {
        version: 1,
        rules: ext[routineKey],
        map: ext["org.openaudit.cycle-map"] ?? standard,
      },
    );
    return v.success ? [{ id: g[0].id, job: v.data, r: v.data.rules }] : [];
  });
  function load(job: Job) {
    set(job.rules);
    configure(job.map);
    keepLegacy(job.version === 1);
    const options = job.version === 2 ? job : null;
    setSecond(options?.second ?? null);
    attach(undefined);
    reset((n) => n + 1);
    setSize(options?.sample?.size ?? 0);
    setSeed(options?.sample?.seed ?? "");
    repeat(options?.interval ?? 0);
    say("Job loaded. Choose the original listing files to replay.");
  }
  async function saveDraft(digest?: string, escalated = 0) {
    if (!result) return;
    const { job, analysis: a } = result;
    const procedure = [
      JSON.stringify(a.rules),
      "A · " + result.source + " · SHA-256 " + result.hash,
      result.secondHash &&
        "B · " + result.secondSource + " · SHA-256 " + result.secondHash,
      "Run SHA-256 " + result.digest,
      digest && "Follow-up SHA-256 " + digest,
      "Repeat the local job using the retained sources. Inspect the findings and supporting evidence.",
    ]
      .filter(Boolean)
      .join("\n");
    const title = a.rules.cycle + " cycle" + (digest ? " findings" : "");
    await append(
      {
        ...paper(title, procedure),
        result:
          a.flagged +
          " flagged groups of " +
          a.rows.length +
          " · " +
          a.sequence.length +
          " sequence issues · " +
          result.selected.length +
          " sampled" +
          (digest
            ? " · " +
              result.queue.length +
              " responses · " +
              escalated +
              " escalated"
            : " · routine only"),
      },
      undefined,
      [],
      () =>
        say(
          digest
            ? "Findings saved as a draft in Workpapers."
            : "Routine saved as a draft in Workpapers.",
        ),
      [],
      {
        [routineKey]: job.version === 1 ? a.rules : { version: 2 },
        [jobKey]: job,
        "org.openaudit.cycle-map": a.map,
      },
    );
  }
  const due = routines.filter(
    (v) => v.r.next && v.r.next <= new Date().toISOString().slice(0, 10),
  );
  const a = result?.analysis;
  const visible =
    a?.rows.filter(
      (r) =>
        (!exceptions || r.flags.length) &&
        (!band || r.band === band) &&
        (!age || ageLabel(r.age) === age) &&
        (r.reference + " " + r.party + " " + r.flags.join(" "))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    ) || [];
  return (
    <details className="group cycleDesk">
      <summary>Cycle testing · {due.length} reminders due</summary>
      <p>
        Map one or two synthetic AUD listings. Each row represents a stage with
        an unsigned amount. Run listing A last. Export any follow-up before
        replacing a run.
      </p>
      <fieldset disabled={busy}>
        <label>
          Load cycle job
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              wait(true);
              try {
                if (f.size > 32000) throw Error("Size");
                load(jobSchema.parse(JSON.parse(await f.text())));
              } catch {
                say("Choose an exported cycle job up to 32 KB.");
              } finally {
                wait(false);
              }
            }}
          />
        </label>
        {routines.map(({ id, r, job }) => (
          <button className="doc" key={id} onClick={() => load(job)}>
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
              onChange={(e) =>
                set({ ...settings, days: Number(e.target.value) })
              }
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
          {settings.cycle !== "Payroll" && " · Credit optional"}. Each stage
          uses one sequence across all parties.
        </p>
        <MapFields
          key={"A" + epoch}
          map={map}
          configure={configure}
          say={say}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={!!second}
            onChange={(e) => {
              setSecond(e.target.checked ? standard : null);
              attach(undefined);
            }}
          />
          Join a second CSV listing
        </label>
        {second && (
          <>
            <p>
              A and B share one stage sequence. Exact reference and party group
              the records across both files. Use disjoint listings to avoid
              counting a transaction twice.
            </p>
            <MapFields
              key={"B" + epoch}
              second
              map={second}
              configure={setSecond}
              say={say}
            />
            <label>
              Listing B CSV
              <input
                key={epoch}
                type="file"
                accept=".csv"
                onChange={(e) => attach(e.target.files?.[0])}
              />
            </label>
          </>
        )}
        <div className="oaRuleFields">
          <label>
            Unflagged groups to sample
            <input
              type="number"
              min="0"
              max="50000"
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
            />
          </label>
          {size > 0 && (
            <label>
              Selection seed
              <input
                value={seed}
                maxLength={128}
                onChange={(e) => setSeed(e.target.value)}
              />
            </label>
          )}
          <label>
            Repeat every (days)
            <input
              type="number"
              min="0"
              max="3650"
              value={interval}
              onChange={(e) => repeat(Number(e.target.value))}
            />
          </label>
        </div>
        <p>
          Zero disables sampling or recurrence. Repeating jobs require a first
          reminder date and a local scheduler. The cutoff remains fixed.
        </p>
        <label>
          Run cycle CSV
          <input
            type="file"
            accept=".csv"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              wait(true);
              say("");
              try {
                if (second && !file)
                  throw Error("Choose listing B before running listing A.");
                if (f.size > 10000000 || (file && file.size > 10000000))
                  throw Error("Use CSV listings up to 10 MB each.");
                const configured = jobSchema.safeParse(
                  legacy && !second && !size && !interval
                    ? { version: 1, rules: settings, map }
                    : {
                        version: 2,
                        rules: settings,
                        map,
                        second: second
                          ? { ...second, caseFold: map.caseFold }
                          : null,
                        sample: size ? { size, seed } : null,
                        interval,
                      },
                );
                if (!configured.success)
                  throw Error(
                    "Check the mappings, dates, threshold, sample seed and repeat interval.",
                  );
                const next = await runFiles(
                  configured.data,
                  new Uint8Array(await f.arrayBuffer()),
                  file ? new Uint8Array(await file.arrayBuffer()) : undefined,
                );
                paginate(0);
                search("");
                selectBand("");
                filter(false);
                setAge("");
                inspect(undefined);
                show({
                  ...next,
                  source: f.name,
                  secondSource: file?.name ?? null,
                });
              } catch (err) {
                say(String(err));
              } finally {
                wait(false);
              }
            }}
          />
        </label>
      </fieldset>
      {msg && <p role="status">{msg}</p>}
      {a && result && (
        <section key={result.digest} aria-label="Last successful cycle run">
          <h3>Last successful run</h3>
          <p>
            A · {result.source}
            {result.secondSource && " · B · " + result.secondSource} ·{" "}
            {a.records.length} source records
          </p>
          <p>
            {a.rules.cycle} · {a.rules.asOf} · {a.flagged} of {a.rows.length}{" "}
            groups flagged · {a.sequence.length} sequence{" "}
            {a.sequence.length === 1 ? "issue" : "issues"}. Re-upload to apply
            new rules.
          </p>
          <div className="cycleTotals">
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
          <div
            role="meter"
            aria-label="Flagged groups"
            className="cycleMeter"
            aria-valuemin={0}
            aria-valuenow={a.flagged}
            aria-valuemax={a.rows.length}
          >
            <span style={{ width: (a.flagged * 100) / a.rows.length + "%" }} />
          </div>
          <h3>Ageing · open AUD</h3>
          <div className="ageBands">
            {a.ageing.map((bucket) => (
              <button
                key={bucket.label}
                aria-pressed={age === bucket.label}
                onClick={() => {
                  setAge(age === bucket.label ? "" : bucket.label);
                  paginate(0);
                }}
              >
                {bucket.label}
                {bucket.label !== "No base date" && " days"}
                <strong>{bucket.open}</strong>
                <span className="ageBar" aria-hidden="true">
                  <span
                    style={{
                      width: (100 * bucket.count) / a.rows.length + "%",
                    }}
                  />
                </span>
                <span>
                  {bucket.count} groups · {bucket.flagged} flagged
                </span>
              </button>
            ))}
          </div>
          <FollowUp run={result} save={saveDraft} disabled={disabled || busy} />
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
          <div
            className="oaTable cycleGroups"
            role="region"
            aria-label="Cycle groups"
            tabIndex={0}
          >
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
                      <button
                        aria-expanded={trace === r.lines[0]}
                        onClick={() =>
                          inspect(trace === r.lines[0] ? undefined : r.lines[0])
                        }
                      >
                        {a.records[r.lines[0] - 2].location}
                        {r.lines.length > 1 ? " +" + (r.lines.length - 1) : ""}
                      </button>,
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
          {trace &&
            visible
              .filter((r) => r.lines[0] === trace)
              .map((r) => (
                <div key={trace}>
                  <h3>
                    {r.reference} · {r.party}
                  </h3>
                  <Records analysis={a} lines={r.lines} />
                </div>
              ))}
          <Parties analysis={a} />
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
                  new TextEncoder().encode(JSON.stringify(result.job, null, 2)),
                )
              }
            >
              Export local job
            </button>
            <button disabled={disabled || busy} onClick={() => saveDraft()}>
              Save routine draft
            </button>
          </div>
        </section>
      )}
    </details>
  );
}

function MapFields({
  map,
  configure,
  say,
  second = false,
}: {
  map: Mapping;
  configure: (v: Mapping) => void;
  say: (message: string) => void;
  second?: boolean;
}) {
  const [headings, headers] = useState<string[]>([]),
    [example, preview] = useState<string[]>([]);
  return (
    <details>
      <summary>
        {second ? "Map listing B" : "Transform columns and dates"}
      </summary>
      <p>
        Assign the six fields, then run the CSV with this mapping. Both listings
        share the case setting.
      </p>
      <label>
        {second ? "Read listing B headings" : "Read headings"}
        <input
          type="file"
          accept=".csv"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              const table = await sheet(f);
              const names = table[0]?.map((v) => v.trim()) || [];
              if (
                names.length < 6 ||
                names.length > 256 ||
                names.some((n) => !n)
              )
                throw Error("Supply between 6 and 256 labelled columns.");
              headers(names);
              preview(table[1] ?? []);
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
            {second ? "Listing B · Map " : "Map "}
            {k}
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
            {example.length > 0 && (
              <small>{example[headings.indexOf(map.columns[i])] || "—"}</small>
            )}
          </label>
        ))}
        <label>
          {second ? "Listing B date format" : "Source date format"}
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
      {!second && (
        <label className="check">
          <input
            type="checkbox"
            checked={map.caseFold}
            onChange={(e) => configure({ ...map, caseFold: e.target.checked })}
          />
          Ignore case in reference and party
        </label>
      )}
      <button
        onClick={() => {
          configure(standard);
          headers([]);
          preview([]);
        }}
      >
        {second ? "Reset listing B columns" : "Use standard columns"}
      </button>
    </details>
  );
}
