import { useState } from "react";
import { config, cycleTest, routineKey, cycles, type Routine } from "./cycles";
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
  const [settings, set] = useState<Routine>({
    cycle: "Purchases",
    days: 30,
    threshold: "10000",
    asOf: "2026-06-30",
    next: "",
  });
  const [result, show] = useState<{
      analysis: ReturnType<typeof cycleTest>;
      hash: string;
      source: string;
    }>(),
    [msg, say] = useState(""),
    [exceptions, filter] = useState(false),
    [busy, wait] = useState(false);
  const routines = [...current(events).heads.values()].flatMap((g) => {
    const v = config.safeParse(g[0].extensions?.[routineKey]);
    return g.length === 1 && v.success ? [{ id: g[0].id, r: v.data }] : [];
  });
  const due = routines.filter(
    (v) => v.r.next && v.r.next <= new Date().toISOString().slice(0, 10),
  );
  const a = result?.analysis;
  return (
    <details className="group">
      <summary>Cycle testing · {due.length} reminders due</summary>
      <p>
        Upload one AUD listing with reference, party, stage, date, amount and
        sequence. The exact reference and party join the stages. Use positive
        amounts and ISO dates.
      </p>
      {routines.map(({ id, r }) => (
        <button
          className="doc"
          key={id}
          onClick={() => {
            set(r);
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
              const analysis = cycleTest(await sheet(f), settings);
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
            apply new rules. Preview shows up to 100 per table.
          </p>
          <p>{a.sequence.slice(0, 10).join(" · ")}</p>
          <label className="check">
            <input
              type="checkbox"
              checked={exceptions}
              onChange={(e) => filter(e.target.checked)}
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
                {a.rows
                  .filter((r) => !exceptions || r.flags.length)
                  .slice(0, 100)
                  .map((r) => (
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
          <details>
            <summary>Totals by party</summary>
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
                  { [routineKey]: a.rules },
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
