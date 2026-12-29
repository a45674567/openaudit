import { current, type Event } from "./core";
import { readiness } from "./audit";
import { folder, opening } from "./accounts";
import { financialSources } from "./financial";
import { useState } from "react";
export function Binder({
  events,
  open,
}: {
  events: Event[];
  open: (target: string) => void;
}) {
  const { heads, approved } = current(events),
    [filter, set] = useState("");
  const papers = [...heads.values()]
    .flat()
    .filter((e) => e.payload.kind === "paper");
  const folders = [
    ...new Set(papers.map((e) => folder(e) || "Unfiled")),
  ].sort();
  return (
    <details className="group">
      <summary>Binder · {folders.length} folders</summary>
      <p>
        Assign a folder while editing a workpaper. Use Permanent for standing
        instructions. Managed rollover copies only selected reviewed procedures.
      </p>
      <label>
        Search binder
        <input
          type="search"
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {folders.map((name) => (
        <section key={name}>
          <h3>{name}</h3>
          {papers.map(
            (e) =>
              e.payload.kind === "paper" &&
              (folder(e) || "Unfiled") === name &&
              e.payload.title.toLowerCase().includes(filter.toLowerCase()) && (
                <button
                  type="button"
                  className="doc"
                  key={e.id}
                  onClick={() => open(e.target)}
                >
                  {e.payload.title} ·{" "}
                  {heads.get(e.target)!.length > 1
                    ? "Conflict"
                    : approved.has(e.id)
                      ? "Reviewed"
                      : e.payload.ready
                        ? "Submitted"
                        : "Draft"}
                </button>
              ),
          )}
        </section>
      ))}
      {opening(events).length > 0 && (
        <p>
          {opening(events).length} comparative balances carried from the prior
          file. Check opening differences in Analytics.
        </p>
      )}
    </details>
  );
}
export function RolloverChoice({ events }: { events: Event[] }) {
  const [enabled, toggle] = useState(false);
  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          name="managed"
          checked={enabled}
          onChange={(e) => toggle(e.target.checked)}
        />
        Choose reviewed templates and balances
      </label>
      {enabled && <CarryOptions events={events} />}
    </>
  );
}
function CarryOptions({ events }: { events: Event[] }) {
  const { papers, invalid } = readiness(events),
    { approved } = current(events);
  return (
    <fieldset>
      <legend>Managed rollover</legend>
      <p>
        Only the items selected here will be copied. No conclusions, review
        decisions or original documents transfer.
      </p>
      {papers.map(
        ([v]) =>
          v.payload.kind === "paper" &&
          !v.extensions?.["org.openaudit.statement-checks"] &&
          !v.extensions?.["org.openaudit.specialist"] &&
          !v.extensions?.["org.openaudit.cycle"] &&
          !v.extensions?.["org.openaudit.bank"] &&
          (!v.extensions?.["org.openaudit.financial-source"] ||
            !!v.extensions?.["org.openaudit.design"]) &&
          v.payload.ready &&
          !invalid.has(v.target) &&
          approved.has(v.id) && (
            <label className="check" key={v.id}>
              <input type="checkbox" name="template" value={v.id} />
              {folder(v) || "Unfiled"} · {v.payload.title}
            </label>
          ),
      )}
      <label>
        Reviewed comparative balances
        <select name="schedule">
          <option value="">No balances</option>
          {financialSources(events)
            .filter((s) => !s.exceptions && !s.net)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.id.slice(0, 8)}
              </option>
            ))}
        </select>
      </label>
    </fieldset>
  );
}
