import { useState } from "react";
import { current, type Event } from "./core";
import { readiness, type Append } from "./audit";
import {
  returnedKey,
  returned,
  returnRecord,
  retest,
  issueId,
  type ReturnRecord,
  type Difference,
} from "./returned";
import { checkWordReturn } from "./word-return";
import { checkReturn, markReturn, wordExceptions } from "./accounts-check";
import { binderKey } from "./accounts";
import { sourcesKey } from "./verification";
import { paper } from "./pilot";
import { download } from "./files";

type Comparison = (
  | Awaited<ReturnType<typeof checkReturn>>
  | Awaited<ReturnType<typeof checkWordReturn>>
) & {
  base: string;
  prior?: Event;
};
// Emphasise the range between the first and last changed words. Keep
// whitespace and the complete surrounding text available for review.
function wording(text: string, other: string) {
  if (!text) return "(blank)";
  const a = text.split(/(\s+)/u),
    b = other.split(/(\s+)/u);
  const n = Math.min(a.length, b.length);
  let first = 0,
    last = 0;
  while (first < n && a[first] === b[first]) first++;
  while (last < n - first && a[a.length - 1 - last] === b[b.length - 1 - last])
    last++;
  const end = a.length - last;
  return (
    <>
      {a.slice(0, first).join("")}
      <strong className="wordChange">{a.slice(first, end).join("")}</strong>
      {a.slice(end).join("")}
    </>
  );
}

function Issues({
  items,
  edit,
}: {
  items: Difference[];
  edit?: (i: number, text: string) => void;
}) {
  return (
    <ol className="returnList">
      {items.map((f, i) => (
        <li key={issueId(f)}>
          <strong>
            {f.cell} · {f.check}
          </strong>
          <p>{f.label}</p>
          <dl>
            <dt>Expected</dt>
            <dd>
              {f.cell.startsWith("Word!")
                ? wording(f.expected, f.observed)
                : f.expected || "(blank)"}
            </dd>
            <dt>Returned</dt>
            <dd>
              {f.cell.startsWith("Word!")
                ? wording(f.observed, f.expected)
                : f.observed || "(blank)"}
            </dd>
          </dl>
          {edit ? (
            <label>
              Explanation for {f.cell} · {f.check}
              <textarea
                rows={2}
                maxLength={500}
                placeholder="Leave blank to keep open"
                value={f.explanation}
                onChange={(e) => edit(i, e.target.value)}
              />
            </label>
          ) : (
            <p>{f.explanation || "Open"}</p>
          )}
        </li>
      ))}
    </ol>
  );
}
const count = (v: ReturnRecord) =>
  v.findings.filter((f) => !f.explanation.trim()).length;
function Results({
  record: r,
  edit,
}: {
  record: ReturnRecord;
  edit?: (i: number, text: string) => void;
}) {
  return (
    <>
      <h3>
        {r.findings.length}{" "}
        {r.findings.length === 1 ? "difference" : "differences"} · {count(r)}{" "}
        open · {r.cleared.length} no longer seen
      </h3>
      <p>
        {r.file} · {r.template} · {r.checks} checks by {r.checkedBy}
      </p>
      {r.restart && (
        <p role="alert">
          Reporting revision or preparation file changed. This starts a new
          baseline. Earlier differences remain in history.
        </p>
      )}
      <details>
        <summary>File fingerprints</summary>
        <p>Preparation SHA-256 · {r.preparation}</p>
        <p>
          {r.word ? "Word document" : "Workbook"} SHA-256 ·{" "}
          {r.word ?? r.workbook}
        </p>
        <p>Reporting revision · {r.report}</p>
      </details>
      {r.word && (
        <p>
          Word locations count body paragraphs (P) separately from tables (T),
          rows (R) and columns (C), starting at 1. Headers count as rows.
          Underlining spans the first to last changed word.
        </p>
      )}
      <Issues items={r.findings} edit={edit} />
      {r.cleared.length > 0 && (
        <details>
          <summary>Previous differences no longer seen</summary>
          <Issues items={r.cleared} />
        </details>
      )}
    </>
  );
}
export function ReturnedAccounts({
  events,
  actor,
  disabled,
  append,
}: {
  events: Event[];
  actor: string;
  disabled: boolean;
  append: Append;
}) {
  const [word, chooseWord] = useState(false),
    [test, set] = useState<Comparison>(),
    [status, say] = useState(""),
    [busy, lock] = useState(false);
  const { heads, approved } = current(events);
  const previous = [...heads.values()]
    .flat()
    .filter((e) => e.extensions?.[returnedKey] !== undefined);
  const matching = previous.filter((p) => !!returnRecord(p)?.word === word);
  const report = previous.length ? readiness(events).reporting : undefined;
  const base = JSON.stringify([actor, ...events.map((e) => e.id).sort()]);
  const stale = test && test.base !== base;
  async function run(task: () => Promise<void>) {
    say("");
    lock(true);
    try {
      await task();
    } catch (err) {
      say(err instanceof Error ? err.message : "Check the draft files.");
    } finally {
      lock(false);
    }
  }
  async function save(t: Comparison) {
    const r = returned.parse(t.record);
    const p = paper(
      (r.word ? "Returned Word · " : "Returned accounts · ") + r.template,
      r.word
        ? "Compare both periods, notes, policies and account tables in the returned Word document against the reviewed " +
            t.d.period +
            " sources and retained wording. Check layout, disclosures and the final report separately."
        : "Compare the returned workbook with the reviewed " +
            t.d.period +
            " figures and retained wording. Recalculate statement totals, both periods and note ties. Inspect explanations and check the final report separately.",
      "ASA 500",
    );
    p.owner = actor;
    p.assertion = "Presentation";
    if (r.word)
      p.risk =
        "Returned wording and amounts may differ from the reviewed figures and original preparation.";
    p.result =
      [
        r.file +
          " · " +
          r.checks +
          " checks · " +
          r.findings.length +
          (r.findings.length === 1 ? " difference · " : " differences · ") +
          count(r) +
          " open · " +
          r.cleared.length +
          " no longer seen",
        r.word ? "Word SHA-256 " + r.word : "Workbook SHA-256 " + r.workbook,
        "Preparation SHA-256 " + r.preparation,
        r.restart ? "New baseline. Review prior differences separately." : "",
        ...r.findings.map(
          (f) =>
            issueId(f) + " · " + f.label + " · " + (f.explanation || "Open"),
        ),
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 9700) +
      "\nFull values and explanations in Reporting → Check returned accounts and the evidence workbook.";
    await append(
      p,
      t.prior?.target,
      t.prior ? [t.prior.id] : [],
      () => {
        set(undefined);
        say("Returned accounts saved in Workpapers.");
      },
      [],
      { [binderKey]: "Reporting", [sourcesKey]: t.d.source, [returnedKey]: r },
    );
  }
  return (
    <details className="group">
      <summary>Check returned accounts</summary>
      <p>
        Compare a returned Excel or Word draft with your retained preparation
        and reviewed figures. Keep both files separately. Word and Excel have
        separate workpapers. Review presentation, disclosures and the final
        report independently.
      </p>
      {previous.map((p) => {
        const r = returnRecord(p)!;
        return (
          <details className="accountsEditor" key={p.id}>
            <summary>
              {r.word ? "Word" : "Excel"} · {r.template} · {count(r)} open ·{" "}
              {heads.get(p.target)?.length !== 1
                ? "Conflict"
                : report?.status !== "Reviewed" ||
                    report.group[0]?.id !== r.report
                  ? "Reassess"
                  : approved.has(p.id)
                    ? "Reviewed revision"
                    : "Draft"}{" "}
              · {p.at.slice(0, 10)}
            </summary>
            <Results record={r} />
          </details>
        );
      })}
      <form
        className="accountsEditor"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          set(undefined);
          void run(async () => {
            const checked = await (word ? checkWordReturn : checkReturn)(
              events,
              form.get("baseline") as File,
              form.get("returned") as File,
              actor,
            );
            const choices = matching.filter(
              (p) => returnRecord(p)?.template === checked.record.template,
            );
            const prior =
              choices.length < 2
                ? choices[0]
                : choices.find((e) => e.id === form.get("prior"));
            if (choices.length > 1 && !prior)
              throw Error("Select the previous check for this template.");
            if (prior && heads.get(prior.target)?.length !== 1)
              throw Error(
                "Resolve the competing versions in Workpapers first.",
              );
            set({
              ...checked,
              base,
              prior,
              record: retest(checked.record, prior),
            });
          });
        }}
      >
        <fieldset
          className="returnFiles"
          disabled={busy}
          onChange={() => {
            set(undefined);
            say("");
          }}
        >
          <legend>Comparison files</legend>
          <label>
            Returned draft format
            <select
              value={word ? "Word" : "Excel"}
              onChange={(e) => chooseWord(e.target.value === "Word")}
            >
              <option value="Excel">Excel workbook (.xlsx)</option>
              <option value="Word">Word document (.docx)</option>
            </select>
          </label>
          {word && (
            <p>
              Use the original OpenAudit layout, up to 12 MB. This compares body
              text and table cells, including both periods. Resolve tracked
              changes separately. Formatting and page layout need manual review.
            </p>
          )}
          <label>
            Original Preparation.json
            <input type="file" name="baseline" required accept=".json" />
          </label>
          <label>
            {word ? "Returned Word document" : "Returned workbook"}
            <input
              key={word ? "docx" : "xlsx"}
              type="file"
              name="returned"
              required
              accept={word ? ".docx" : ".xlsx"}
            />
          </label>
          {matching.length > 1 && (
            <label>
              Previous check for duplicate templates
              <select name="prior">
                <option value="">Match by template</option>
                {matching.map((p) => (
                  <option key={p.id} value={p.id}>
                    {returnRecord(p)?.template} · {p.by} · {p.at}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="submit">Compare returned draft</button>
        </fieldset>
        {stale ? (
          <p role="alert">The engagement changed. Run the comparison again.</p>
        ) : (
          test && (
            <section
              className="statementNote"
              aria-label="Returned draft results"
            >
              <Results
                record={test.record}
                edit={(i, text) =>
                  set({
                    ...test,
                    record: {
                      ...test.record,
                      findings: test.record.findings.map((f, j) =>
                        i === j ? { ...f, explanation: text } : f,
                      ),
                    },
                  })
                }
              />
              <p>
                Explain each difference or retest a corrected draft. Open items
                prevent completion. Saving{" "}
                {test.prior
                  ? "revises the existing workpaper and requires fresh review"
                  : "creates a draft workpaper"}
                . Unsaved explanations are temporary.
              </p>
              <div className="statementTitle">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await download(
                        test.book
                          ? "Checked accounts.xlsx"
                          : "Word differences.xlsx",
                        test.book
                          ? await markReturn(test.d, test.book, test.record)
                          : await wordExceptions(test.record),
                      );
                    })
                  }
                >
                  {test.book
                    ? "Download marked workbook"
                    : "Download Word differences"}
                </button>
                <button
                  type="button"
                  disabled={busy || disabled}
                  onClick={() => void run(() => save(test))}
                >
                  Save accounts check
                </button>
              </div>
            </section>
          )
        )}
        {status && <p role="status">{status}</p>}
      </form>
    </details>
  );
}
