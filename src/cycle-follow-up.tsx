import { useState, useMemo } from "react";
import { download } from "./files";
import { hash } from "./bytes";
import {
  followUp,
  cycleResponse,
  restoreFollowUp,
  reviewDigest,
  type CycleRun,
  type Response,
} from "./cycle-run";

type Analysis = CycleRun["analysis"];
export function Records({
  analysis,
  lines,
}: {
  analysis: Analysis;
  lines: number[];
}) {
  const [page, move] = useState(0);
  return (
    <>
      <div
        className="oaTable"
        tabIndex={0}
        role="region"
        aria-label="Mapped source records"
      >
        <table>
          <thead>
            <tr>
              {[
                "Record",
                "Reference",
                "Party",
                "Stage",
                "Date",
                "AUD",
                "Sequence",
              ].map((n) => (
                <th key={n}>{n}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.slice(page * 50, (page + 1) * 50).map((n) => {
              const row = analysis.records[n - 2];
              return (
                <tr key={n}>
                  {Object.values(row).map((value, i) => (
                    <td key={i}>{value}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {lines.length > 50 && (
        <div className="oaTools">
          <button type="button" disabled={!page} onClick={() => move(page - 1)}>
            Earlier records
          </button>
          {page + 1} of {Math.ceil(lines.length / 50)}
          <button
            type="button"
            disabled={(page + 1) * 50 >= lines.length}
            onClick={() => move(page + 1)}
          >
            More records
          </button>
        </div>
      )}
    </>
  );
}
export function Parties({ analysis }: { analysis: Analysis }) {
  const [query, set] = useState(""),
    [page, move] = useState(0);
  const found = analysis.parties.filter((p) =>
    p.party.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <details>
      <summary>Totals by party · {analysis.parties.length}</summary>
      <label>
        Find a party
        <input
          type="search"
          value={query}
          onChange={(e) => {
            set(e.target.value);
            move(0);
          }}
        />
      </label>
      <div className="oaTable">
        <table>
          <thead>
            <tr>
              <th>Party</th>
              <th>Groups</th>
              <th>Flagged</th>
              <th>Net AUD</th>
              <th>Open AUD</th>
            </tr>
          </thead>
          <tbody>
            {found.slice(page * 100, (page + 1) * 100).map((p) => (
              <tr key={p.party}>
                <td>{p.party}</td>
                <td>{p.count}</td>
                <td>{p.flagged}</td>
                <td>{p.net}</td>
                <td>{p.open}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="oaTools">
        <button disabled={!page} onClick={() => move(page - 1)}>
          Earlier parties
        </button>
        {found.length} parties · {page + 1} of{" "}
        {Math.max(1, Math.ceil(found.length / 100))}
        <button
          disabled={(page + 1) * 100 >= found.length}
          onClick={() => move(page + 1)}
        >
          More parties
        </button>
      </div>
    </details>
  );
}

export function FollowUp({
  run,
  save,
  disabled,
}: {
  run: CycleRun;
  save: (digest: string, escalated: number) => Promise<void>;
  disabled: boolean;
}) {
  const [responses, update] = useState(new Map<string, Response>());
  const [status, setStatus] = useState("Pending"),
    [cursor, move] = useState(0),
    [query, search] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const { queue, analysis: a } = run;
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return queue.filter((v) => {
      const saved = responses.get(v.id);
      if (status !== "All" && (saved?.status ?? "Pending") !== status)
        return false;
      if (!term) return true;
      const row = a.rows[v.index];
      const label =
        v.type === "Sequence"
          ? a.sequence[v.index]
          : [row.reference, row.party, ...row.flags].join(" ");
      return [v.id, v.type, label, saved?.reason, saved?.evidence]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [queue, a, query, responses, status]);
  const index = Math.min(cursor, Math.max(0, filtered.length - 1));
  const entry = filtered[index],
    response = entry && responses.get(entry.id);
  const sequence = entry?.type === "Sequence";
  const row = entry && !sequence ? a.rows[entry.index] : undefined;
  const escalated = [...responses.values()].filter(
    (r) => r.status === "Escalated",
  ).length;
  const pending = queue.length - responses.size;
  const schedule = () =>
    followUp(
      run,
      queue.flatMap((i) => (responses.has(i.id) ? [responses.get(i.id)!] : [])),
    );
  async function perform(action: () => Promise<void>) {
    wait(true);
    say("");
    try {
      await action();
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <details className="cycleFollow">
      <summary>
        Follow-up · {pending} pending · {escalated} escalated
      </summary>
      <p>
        Flagged groups {a.flagged} · Sequence issues {a.sequence.length} ·
        Sampled groups {run.selected.length}. Include every item regardless of
        table filters. Save a local copy before changing jobs or leaving
        Analytics.
      </p>
      <fieldset disabled={busy}>
        <div className="oaTools">
          <label>
            Review status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                move(0);
                say("");
              }}
            >
              {["Pending", "Explained", "Escalated", "All"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Find follow-up
            <input
              value={query}
              type="search"
              placeholder="Reference or issue"
              onChange={(e) => {
                search(e.target.value);
                move(0);
              }}
            />
          </label>
          <button disabled={!index} onClick={() => move(index - 1)}>
            Previous item
          </button>
          <span>
            {entry ? index + 1 : 0} of {filtered.length}
          </span>
          <button
            disabled={index + 1 >= filtered.length}
            onClick={() => move(index + 1)}
          >
            Next item
          </button>
        </div>
        {entry ? (
          <form
            key={entry.id}
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const answer = {
                id: entry.id,
                status: data.get("decision"),
                evidence: data.get("support"),
                reason: data.get("reason"),
              };
              try {
                const parsed = cycleResponse.safeParse(answer);
                if (!parsed.success)
                  throw Error(
                    "Choose a disposition, evidence reference and short reason (960 bytes combined).",
                  );
                const value = parsed.data;
                update(new Map(responses).set(entry.id, value));
                say(
                  "Recorded " +
                    value.id +
                    " · " +
                    value.status +
                    ". Download the follow-up file to keep your notes.",
                );
              } catch (error) {
                say(String(error));
              }
            }}
          >
            <h3>
              {entry.type} ·{" "}
              {row
                ? row.reference + " · " + row.party
                : a.sequence[entry.index]}
            </h3>
            {row ? (
              <p>
                {row.flags.join(" · ") || "Inspect this unflagged group."} ·
                Open AUD {row.open}
              </p>
            ) : (
              <p>Check the sequence against these source records.</p>
            )}
            <Records
              analysis={a}
              lines={row ? row.lines : a.sequenceLinks[entry.index]}
            />
            <div className="oaRuleFields">
              <label>
                Disposition
                <select
                  name="decision"
                  defaultValue={response?.status ?? ""}
                  required
                >
                  <option value="">Choose…</option>
                  <option>Explained</option>
                  <option>Escalated</option>
                </select>
              </label>
              <label>
                Evidence reference
                <input
                  name="support"
                  defaultValue={response?.evidence}
                  required
                  maxLength={120}
                />
              </label>
            </div>
            <label>
              Fingerprint a synthetic file instead (optional)
              <input
                type="file"
                onChange={(e) => {
                  const f = e.target.files?.[0],
                    form = e.target.form;
                  e.target.value = "";
                  if (!f || !form) return;
                  void perform(async () => {
                    if (f.size > 10000000 || !f.size)
                      throw Error("Select a nonempty file up to 10 MB.");
                    const fingerprint = await hash(
                      new Uint8Array(await f.arrayBuffer()),
                    );
                    (
                      form.elements.namedItem("support") as HTMLInputElement
                    ).value = "SHA-256 " + fingerprint;
                    say("Fingerprint ready. Retain the file separately.");
                  });
                }}
              />
            </label>
            <label>
              Follow-up reason
              <textarea
                name="reason"
                defaultValue={response?.reason}
                required
                maxLength={300}
                rows={2}
              />
            </label>
            <button className="primary" type="submit">
              Record response
            </button>
          </form>
        ) : (
          <p>No matching items in this view.</p>
        )}
        <div className="oaTools">
          <button
            onClick={() =>
              perform(async () => {
                await download(
                  "Cycle-follow-up.json",
                  new TextEncoder().encode(JSON.stringify(schedule())),
                );
              })
            }
          >
            Download follow-up
          </button>
          <button
            disabled={disabled || pending > 0}
            onClick={() =>
              perform(async () =>
                save(await reviewDigest(schedule()), escalated),
              )
            }
          >
            Save findings draft
          </button>
        </div>
        {!responses.size && (
          <label>
            Resume follow-up
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                void perform(async () => {
                  if (f.size > 100000000)
                    throw Error("Use follow-up files up to 100 MB.");
                  const entries = restoreFollowUp(
                    run,
                    JSON.parse(await f.text()),
                  );
                  update(new Map(entries.map((r) => [r.id, r])));
                  setStatus("Pending");
                  search("");
                  move(0);
                  say(
                    "Restored " +
                      entries.length +
                      " responses. Inspect the supporting evidence independently.",
                  );
                });
              }}
            />
          </label>
        )}
        <p>
          The draft records counts and a fingerprint. Keep the follow-up, job
          and original listings together. Escalations still require
          investigation.
        </p>
      </fieldset>
      <p role="status">{busy ? "Checking…" : message}</p>
    </details>
  );
}
