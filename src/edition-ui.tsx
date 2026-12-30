import { useState } from "react";
import { ZodError } from "zod";
import { select, type Entry, type Item, type firmState } from "./firm";
import { uuid } from "./core";
import { hash } from "./bytes";
import { identity } from "./quality";
import { Details } from "./firm-form";
import { library, type Area } from "./methods";
import { scenarios } from "./programme";
import {
  type Edition,
  ruleAssertions,
  ruleMethods,
  triggers,
  type Rule,
} from "./methodology";
import { download } from "./files";

type State = ReturnType<typeof firmState>;
type Common = {
  state: State;
  by: string;
  today: string;
  submit: (e: Entry) => Promise<void>;
};
const blank = (): Rule => ({
  when: "always",
  method: "Test of details",
  assertion: "Occurrence",
  procedure: "",
});
function message(err: unknown) {
  return err instanceof ZodError
    ? err.issues.map((i) => i.message).join(" ")
    : String(err);
}
export function EditionEditor({
  state,
  by,
  today,
  target,
  submit,
  close,
}: Common & { target?: string; close: () => void }) {
  // Pin the compared parents. A sync while editing must not silently supersede them.
  const [original] = useState(state);
  const parents = select(original.heads.get(target ?? "") ?? [], "Methodology");
  const prior = parents[0]?.data;
  const edition = 1 + Math.max(0, ...parents.map((p) => p.data.edition));
  const [area, choose] = useState<Area>(prior?.area ?? "Inventory");
  const [rules, set] = useState<Rule[]>(prior?.rules ?? [blank()]);
  const [error, warn] = useState(""),
    [busy, wait] = useState(false);
  function patch(i: number, values: Partial<Rule>) {
    set(rules.map((r, n) => (n === i ? { ...r, ...values } : r)));
  }
  return (
    <form
      className="group editionEditor"
      onSubmit={async (ev) => {
        ev.preventDefault();
        const f = new FormData(ev.currentTarget),
          id = uuid();
        wait(true);
        try {
          await submit({
            id,
            target: target ?? id,
            parents: parents.map((v) => v.id),
            by,
            at: new Date().toISOString(),
            date: today,
            system: original.system!.id,
            change: String(f.get("change") ?? ""),
            data: {
              kind: "Methodology",
              status: "Draft",
              area,
              rules,
              title: String(f.get("title")),
              period: {
                label: String(f.get("periodLabel")),
                start: String(f.get("start")),
                end: String(f.get("end")),
                standards: String(f.get("standards")),
              },
              edition,
            },
          });
          close();
        } catch (err) {
          warn(message(err));
          wait(false);
        }
      }}
    >
      <div className="firmRow">
        <h3>Methodology · Edition {edition}</h3>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
      <p>
        These rules add to AU-2. Write reusable instructions for synthetic
        engagements. Leave out names, client facts and confidential references.
      </p>
      {parents.length > 1 && (
        <p>
          Compare all versions. The editor starts from the first version below.
        </p>
      )}
      {parents.map((e) => (
        <Details key={e.id} entry={e} />
      ))}
      <div className="riskGrid">
        <label>
          Methodology title
          <input
            required
            maxLength={120}
            name="title"
            defaultValue={prior?.title}
          />
        </label>
        <label>
          Audit area
          <select
            disabled={!!prior}
            value={area}
            onChange={(e) => choose(e.target.value as Area)}
          >
            {Object.keys(library).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="methodRule">
        <legend>Approved reporting period</legend>
        <p>
          Use the same period label as the engagement. Include the applicable
          standards and compilation references in the public file.
        </p>
        <label>
          Reporting period label
          <input
            required
            name="periodLabel"
            maxLength={120}
            placeholder="FY 2026"
            defaultValue={prior?.period?.label}
          />
        </label>
        <div className="riskGrid">
          <label>
            Period start
            <input
              required
              type="date"
              name="start"
              defaultValue={prior?.period?.start}
            />
          </label>
          <label>
            Period end
            <input
              required
              type="date"
              name="end"
              defaultValue={prior?.period?.end}
            />
          </label>
        </div>
        <label>
          AUASB compilation references
          <textarea
            required
            name="standards"
            maxLength={1500}
            defaultValue={prior?.period?.standards}
          />
        </label>
      </fieldset>
      <p>Area question · {scenarios[area].question}</p>
      {rules.map((r, i) => (
        <fieldset className="methodRule" key={i}>
          <legend>Procedure {i + 1}</legend>
          <div className="riskGrid">
            <label>
              Include when
              <select
                value={r.when}
                onChange={(e) =>
                  patch(i, { when: e.target.value as Rule["when"] })
                }
              >
                {Object.entries(triggers).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assertion
              <select
                value={r.assertion}
                onChange={(e) =>
                  patch(i, { assertion: e.target.value as Rule["assertion"] })
                }
              >
                {ruleAssertions.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Method
              <select
                value={r.method}
                onChange={(e) =>
                  patch(i, { method: e.target.value as Rule["method"] })
                }
              >
                {ruleMethods.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Procedure text
            <textarea
              value={r.procedure}
              onChange={(e) => patch(i, { procedure: e.target.value })}
              required
              maxLength={1500}
            />
          </label>
          {rules.length > 1 && (
            <button
              type="button"
              onClick={() => set(rules.filter((_, n) => n !== i))}
            >
              Remove procedure {i + 1}
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        disabled={rules.length === 8}
        onClick={() => set([...rules, blank()])}
      >
        Add procedure
      </button>
      {prior && (
        <label>
          Reason for revision and resolution of differences
          <textarea required maxLength={5000} name="change" />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        Save edition draft
      </button>
    </form>
  );
}

export function EditionPanel({
  read,
  state,
  by,
  today,
  submit,
  entry: e,
  director,
  pending,
  revise,
}: Common & {
  read: () => Promise<Edition>;
  entry: Item<"Methodology">;
  director: boolean;
  pending: boolean;
  revise: () => void;
}) {
  const [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [digest, show] = useState("");
  const d = e.data,
    draft = d.status === "Draft",
    ready = d.status === "Approved";
  const current = e.system === state.system?.id && e.date <= today;
  const own = identity(by) === identity(e.by);
  async function run(fn: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await fn();
    } catch (err) {
      warn(message(err));
    } finally {
      wait(false);
    }
  }
  return (
    <article className="group editionPanel">
      <div className="firmRow">
        <h3>
          {d.title} · Edition {d.edition}
        </h3>
        <strong>{d.status}</strong>
      </div>
      <p>
        {d.area} · {e.by} · {e.date}
      </p>
      {d.period ? (
        <>
          <p>
            <strong>{d.period.label}</strong> · {d.period.start} to{" "}
            {d.period.end}
          </p>
          <p>AUASB references · {d.period.standards}</p>
        </>
      ) : (
        <p>
          Legacy edition without a reporting period. Create the next edition and
          obtain approval before distribution.
        </p>
      )}
      {e.change && <p>{e.change}</p>}
      <ol>
        {d.rules.map((r, i) => (
          <li key={i}>
            <b>
              {triggers[r.when]} · {r.assertion}
            </b>
            <small>{r.method}</small>
            {r.procedure}
          </li>
        ))}
      </ol>
      {!current ? (
        <p>
          Check the record date and revise under the current quality system
          before use.
        </p>
      ) : (
        <>
          {draft && d.period && (own || !director) && (
            <p>A different firm director must review this draft.</p>
          )}
          {((draft && d.period) || ready) && director && !(draft && own) && (
            <details>
              <summary>{draft ? "Review edition" : "Withdraw edition"}</summary>
              <form
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const change = String(
                    new FormData(ev.currentTarget).get("change"),
                  );
                  void run(() =>
                    submit({
                      ...e,
                      id: uuid(),
                      parents: [e.id],
                      by,
                      date: today,
                      at: new Date().toISOString(),
                      change,
                      data: { ...d, status: draft ? "Approved" : "Withdrawn" },
                    }),
                  );
                }}
              >
                <label>
                  {draft
                    ? "Review scope and justification"
                    : "Reason for withdrawal"}
                  <textarea name="change" required maxLength={5000} />
                </label>
                <button disabled={busy} className={draft ? "primary" : ""}>
                  {draft ? "Approve edition" : "Confirm withdrawal"}
                </button>
              </form>
            </details>
          )}
          {ready &&
            d.period &&
            (pending ? (
              <p>Sync pending firm changes before export.</p>
            ) : (
              <>
                <p>
                  Export includes the title, area, period, references, rules and
                  revision IDs. Check the wording for sensitive information
                  before sharing.
                </p>
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      const edition = await read();
                      const data = new TextEncoder().encode(
                        JSON.stringify(edition, null, 2),
                      );
                      await download(
                        "Methodology-" + edition.edition + ".json",
                        data,
                      );
                      show(await hash(data));
                    })
                  }
                >
                  Export methodology
                </button>
                {digest && (
                  <p role="status">
                    Compare this SHA-256 with the file in Planning · {digest}
                  </p>
                )}
              </>
            ))}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button onClick={revise}>Create next edition</button>
    </article>
  );
}
