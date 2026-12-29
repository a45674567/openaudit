import {
  authorityKey,
  inventoryHash,
  permanent,
  preparePeriod,
  instruction as periodInstruction,
} from "./rollover";
import { openTeamPeriod, type Connection } from "./store";
import { current, decimal, type Event } from "./core";
import { readiness } from "./audit";
import { folder, opening } from "./accounts";
import { financialSources } from "./financial";
import { useState } from "react";

const countLabel = (total: number, noun: string) =>
  total + " " + noun + (total === 1 ? "" : "s");
function Comparatives({ rows }: { rows: ReturnType<typeof opening> }) {
  if (!rows.length) return null;
  return (
    <div className="ledger">
      <table>
        <caption>Prior adjusted balances · AUD</caption>
        <thead>
          <tr>
            <th>Account</th>
            <th>Caption</th>
            <th>Prior</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.account}>
              <td>{r.account}</td>
              <td>{r.caption}</td>
              <td>{decimal(BigInt(r.prior))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Binder({
  events,
  open,
}: {
  events: Event[];
  open: (target: string) => void;
}) {
  const { heads, approved } = current(events),
    [filter, set] = useState(""),
    [status, show] = useState("All"),
    [category, choose] = useState("All");
  const { invalid } = readiness(events);
  const describe = (e: Event) =>
    heads.get(e.target)!.length > 1
      ? "Conflict"
      : invalid.has(e.target)
        ? "Reassess"
        : approved.has(e.id)
          ? "Reviewed"
          : e.payload.kind === "paper" && e.payload.ready
            ? "Submitted"
            : "Draft";
  const protectedIds = new Set(events.filter(permanent).map((e) => e.target));
  const root = events.find((e) => e.payload.kind === "eng");
  const authority = root?.extensions?.[authorityKey];
  const origin = root?.extensions?.["org.openaudit.rollover"];
  const rows = opening(events);
  const papers = [...heads.values()]
    .flat()
    .filter((e) => e.payload.kind === "paper");
  const matching = papers.filter(
    (e) =>
      e.payload.kind === "paper" &&
      (status === "All" || describe(e) === status) &&
      (category === "All" ||
        (category === "Permanent") === protectedIds.has(e.target)) &&
      [e.payload.title, e.payload.standard, e.payload.owner, folder(e)].some(
        (v) => v.toLowerCase().includes(filter.trim().toLowerCase()),
      ),
  );
  const folders = [
    ...new Set(papers.map((e) => folder(e) || "Unfiled")),
  ].sort();
  return (
    <details className="group">
      <summary>Binder · {countLabel(folders.length, "folder")}</summary>
      <p>
        Assign a folder while editing a workpaper. Use Permanent for standing
        instructions. Managed rollover copies only selected reviewed procedures.
      </p>
      <label>
        Search binder
        <input
          type="search"
          placeholder="Title, owner, standard or folder"
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="oaTools">
        <label>
          Review status
          <select value={status} onChange={(e) => show(e.target.value)}>
            {[
              "All",
              "Draft",
              "Submitted",
              "Reviewed",
              "Reassess",
              "Conflict",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          File type
          <select value={category} onChange={(e) => choose(e.target.value)}>
            {["All", "Permanent", "Current period"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <p role="status">
        {matching.length} of {countLabel(papers.length, "workpaper version")}
      </p>
      {folders
        .filter((name) =>
          matching.some((e) => (folder(e) || "Unfiled") === name),
        )
        .map((name) => (
          <section key={name}>
            <h3>{name}</h3>
            {matching.map(
              (e) =>
                e.payload.kind === "paper" &&
                (folder(e) || "Unfiled") === name && (
                  <button
                    type="button"
                    className="doc"
                    key={e.id}
                    onClick={() => open(e.target)}
                  >
                    {e.payload.title} · {describe(e)}
                    {protectedIds.has(e.target) ? " · Permanent" : ""}
                  </button>
                ),
            )}
          </section>
        ))}
      {origin && typeof origin === "object" && !Array.isArray(origin) && (
        <details>
          <summary>
            Prior period · {String(origin.period)} ·{" "}
            {countLabel(rows.length, "comparative balance")}
          </summary>
          <p>Source engagement {String(origin.engagement)}</p>
          {authority &&
            typeof authority === "object" &&
            !Array.isArray(authority) && (
              <p>
                Recorded by {root?.by} · {String(authority.reason)}
              </p>
            )}
          {events
            .filter(
              (e) =>
                e.payload.kind === "paper" &&
                !e.parents.length &&
                e.extensions?.["org.openaudit.rollover"],
            )
            .map((e) => {
              const link = e.extensions!["org.openaudit.rollover"];
              return (
                e.payload.kind === "paper" &&
                link &&
                typeof link === "object" &&
                !Array.isArray(link) && (
                  <p key={e.id}>
                    {e.payload.title} · prior revision {String(link.revision)}
                  </p>
                )
              );
            })}
          <Comparatives rows={rows} />
        </details>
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
              <span>
                {folder(v) || "Unfiled"} · {v.payload.title}
                <br />
                <small>
                  {v.payload.standard} · {v.id.slice(0, 8)}
                </small>
              </span>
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

export function TeamPeriod({
  events,
  connection,
  run,
  opened,
}: {
  events: Event[];
  connection: Connection | null;
  run: (work: () => Promise<void>, message: string) => Promise<void>;
  opened: (id: string, c: Connection) => void;
}) {
  const [error, say] = useState("");
  const [preview, show] = useState<Event[]>();
  const [instruction, confirm] = useState<import("./rollover").Instruction>();
  const [busy, wait] = useState(false);
  return (
    <details className="group">
      <summary>Roll forward team engagement</summary>
      {!connection ? (
        <p>Reconnect as manager to start the next period.</p>
      ) : (
        <>
          <p>
            Use an empty engagement ID assigned to you on this server. Check who
            has access to it. Save and sync changes on all devices first.
          </p>
          <form
            className="teamPeriod"
            onChange={() => {
              show(undefined);
              confirm(undefined);
              say("");
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              say("");
              wait(true);
              run(
                async () => {
                  try {
                    if (instruction && preview) {
                      await openTeamPeriod(instruction, connection);
                      opened(instruction.destination, connection);
                      return;
                    }
                    const c = periodInstruction.parse({
                      eng: events[0].eng,
                      destination: fields.get("destination"),
                      period: fields.get("next"),
                      templates: fields.getAll("template"),
                      source: fields.get("schedule"),
                      reason: fields.get("reason"),
                      snapshot: await inventoryHash(events),
                    });
                    const result = preparePeriod(events, connection.name!, c);
                    confirm(c);
                    show(result);
                  } catch (ex) {
                    confirm(undefined);
                    show(undefined);
                    say(
                      ex instanceof Error && ex.name === "ZodError"
                        ? "Enter a different team ID, a period, a reason and at least one reviewed item."
                        : String(ex),
                    );
                  } finally {
                    wait(false);
                  }
                },
                instruction ? "Creating team period…" : "Checking selection…",
              );
            }}
          >
            <fieldset disabled={busy}>
              <legend>New engagement</legend>
              <label>
                Destination engagement ID
                <input
                  name="destination"
                  required
                  maxLength={36}
                  autoComplete="off"
                />
              </label>
              <label>
                New reporting period
                <input name="next" required maxLength={120} />
              </label>
              <label>
                Reason for rollover
                <textarea name="reason" required maxLength={500} />
              </label>
              <CarryOptions events={events} />
            </fieldset>
            {preview && instruction && (
              <section aria-label="Rollover preview" role="region">
                <p>Destination · {instruction.destination}</p>
                <h3>
                  {instruction.period} ·{" "}
                  {countLabel(preview.length - 1, "template")} ·{" "}
                  {countLabel(opening(preview).length, "comparative balance")}
                </h3>
                <p>
                  Check for prior period information in the text. These
                  instructions will be visible to everyone assigned to the
                  destination.
                </p>
                {preview.slice(1).map(
                  (e) =>
                    e.payload.kind === "paper" && (
                      <p key={e.id}>
                        <strong>
                          {e.payload.title} · {e.payload.standard}
                        </strong>
                        <br />
                        {e.payload.procedure}
                      </p>
                    ),
                )}
                {opening(preview).length > 0 && (
                  <details>
                    <summary>Inspect adjusted balances</summary>
                    <Comparatives rows={opening(preview)} />
                  </details>
                )}
              </section>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {preview ? "Create team period" : "Preview rollover"}
            </button>
          </form>
        </>
      )}
    </details>
  );
}
