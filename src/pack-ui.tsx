import { Continuity } from "./continuity-ui";
import { DigitalCheck, DigitalHistory } from "./digital-ui";
import type { Append } from "./audit";
import { digitalAccounts } from "./digital";
import { DisclosureReview } from "./disclosures-ui";
import { useState, useMemo } from "react";
import {
  accountBasis,
  draftAccounts,
  reviewedDisclosures,
  frameworks,
  newPreparation,
  savePreparation,
  readPreparation,
  translate,
  type AccountBasis,
  type Preparation,
} from "./accounts-pack";
import { type Event } from "./core";
import { sheet, download } from "./files";
import { accountsWord, accountsWorkbook } from "./accounts-export";
import { checkDraftFiles, checkCopies } from "./export-check";
import { StatementEditor } from "./statement-ui";
import { hash } from "./bytes";
import Papa from "papaparse";
import JSZip from "jszip";

export function Currency() {
  const [status, say] = useState("");
  return (
    <details className="group">
      <summary>Translate component balances</summary>
      <p>
        Simple conversion of balanced opening and closing columns to AUD. Apply
        one rate to each period. Review residual cents and historical-rate items
        separately before consolidation.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            file = f.get("componentTrial") as File;
          try {
            const result = translate(
              await sheet(file),
              String(f.get("fx")),
              String(f.get("rateOpen")),
              String(f.get("rateClose")),
            );
            const zip = new JSZip();
            zip.file(
              "translation.json",
              JSON.stringify(
                {
                  ...result,
                  source: file.name,
                  hash: await hash(new Uint8Array(await file.arrayBuffer())),
                },
                null,
                2,
              ),
            );
            if (result.opening === "0.00" && result.closing === "0.00")
              zip.file("component-AUD.csv", Papa.unparse(result.rows));
            await download(
              "Translation.zip",
              await zip.generateAsync({ type: "uint8array" }),
            );
            say(
              "Opening residual " +
                result.opening +
                " · closing " +
                result.closing +
                ". The component CSV is included only if both net to zero.",
            );
          } catch (e) {
            say(String(e));
          }
        }}
      >
        <div className="oaRuleFields">
          <label>
            Currency code
            <input required name="fx" pattern="[A-Z]{3}" defaultValue="NZD" />
          </label>
          <label>
            Opening AUD per unit
            <input name="rateOpen" required />
          </label>
          <label>
            Closing AUD per unit
            <input name="rateClose" required />
          </label>
        </div>
        <label>
          Foreign trial balance
          <input type="file" required name="componentTrial" accept="text/csv" />
        </label>
        <button>Export translation</button>
      </form>
      <p role="status">{status}</p>
    </details>
  );
}

type Props = {
  append: Append;
  events: Event[];
  actor: string;
  disabled: boolean;
};
function DraftCopies({ report, events }: { report: string; events: Event[] }) {
  // A comparison describes only the event history that was present when it
  // began. A retest or sync can arrive while the files are being hashed.
  const history = events.map((e) => e.id).join(",");
  const [result, setResult] = useState({ history, message: "" });
  const say = (message: string) => setResult({ history, message });
  const message =
    result.history === history || !result.message
      ? result.message
      : "Engagement changed. Check the copies again.";
  const [busy, wait] = useState(false);
  return (
    <details className="group">
      <summary>Check draft copies</summary>
      <p>
        Extract the draft ZIP. Select the original Draft checks.json you kept
        separately, both Office files, Preparation.json and facts.json. For a
        version 2 receipt include disclosures.json. Keep the original names.
        Each copy must be 64 MB or smaller.
      </p>
      <p>
        This compares file contents locally. A match cannot authenticate the
        receipt or establish who reviewed the draft.
      </p>
      <label>
        Draft receipt and listed copies
        <input
          type="file"
          multiple
          accept=".json,.xlsx,.docx"
          disabled={busy}
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            say("");
            if (!files.length) return;
            wait(true);
            try {
              const changed = await checkCopies(report, files, events);
              say(
                changed.length
                  ? "Changed since export · " + changed.join(", ")
                  : files.length === 6
                    ? "All five copies match the receipt and the current disclosure approval."
                    : "All four copies match the supplied receipt for this reporting revision.",
              );
            } catch (error) {
              say(error instanceof Error ? error.message : String(error));
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      <p role="status">{busy ? "Checking copies…" : message}</p>
    </details>
  );
}
export function AccountsPack(props: Props) {
  const [opened, open] = useState(false);
  const result = useMemo(() => {
    if (!opened) return;
    try {
      return accountBasis(props.events);
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  }, [props.events, opened]);
  return (
    <details
      className="group"
      onToggle={(e) => {
        if (e.currentTarget.open) open(true);
      }}
    >
      <summary>Financial statement preparation</summary>
      <p>
        Prepare synthetic accounts separately from the audit. Financial amounts
        come from reviewed sources. Check all policy wording, eligibility and
        disclosures independently.
      </p>
      {typeof result === "string" ? (
        <>
          <p>{result}</p>
          <DigitalHistory events={props.events} />
        </>
      ) : (
        result && (
          <Editor key={result.report + props.actor} basis={result} {...props} />
        )
      )}
    </details>
  );
}
function Editor({
  events,
  actor,
  append,
  disabled,
  basis,
}: Props & { basis: AccountBasis }) {
  const [template, set] = useState<Preparation["template"]>(
      "Company · AASB 1060",
    ),
    [drafts, store] = useState<
      Partial<Record<Preparation["template"], Preparation>>
    >({}),
    [pending, stage] = useState<Preparation>(),
    [busy, wait] = useState(false),
    [action, setAction] = useState<"file" | "export">("file"),
    [msg, say] = useState("");
  const active = drafts[template] ?? newPreparation(basis, template, actor);
  function change(d: Preparation) {
    store((previous) => ({ ...previous, [d.template]: d }));
    say("");
  }
  async function run(
    fn: () => Promise<void>,
    where: "file" | "export" = "file",
  ) {
    setAction(where);
    wait(true);
    say("");
    try {
      await fn();
    } catch (err) {
      say(err instanceof Error ? err.message : String(err));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="statementTitle">
        <label>
          Resume accounts draft
          <input
            type="file"
            accept=".json"
            disabled={disabled || busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              stage(undefined);
              void run(async () => stage(await readPreparation(basis, file)));
            }}
          />
        </label>
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() =>
            run(async () => {
              await download(
                "Preparation.json",
                savePreparation(basis, active),
              );
              say(
                "Keep the unencrypted preparation file with your synthetic working files.",
              );
            })
          }
        >
          Save accounts draft
        </button>
      </div>
      <p>
        Save before leaving Reporting or changing the reporting revision. Only
        the selected template is saved. This file stays outside the engagement.
      </p>
      {pending && (
        <div className="statementNote">
          <p>
            {pending.template} · {pending.period} · Saved by {pending.preparer}.
            Resuming replaces this template’s open wording. Review it before
            exporting as {actor}.
          </p>
          <div className="statementTitle">
            <button
              disabled={disabled || busy}
              onClick={() => {
                set(pending.template);
                change({ ...pending, preparer: actor });
                stage(undefined);
              }}
            >
              Resume this draft
            </button>
            <button onClick={() => stage(undefined)}>
              Keep current wording
            </button>
          </div>
        </div>
      )}
      {action === "file" && <p role="status">{msg}</p>}
      <form
        className="accountsEditor"
        onSubmit={(e) => {
          e.preventDefault();
          if (disabled || busy) return;
          const fields = new FormData(e.currentTarget);
          void run(async () => {
            if (active.policies.some((s) => !s.trim()))
              throw Error("Complete each policy and disclosure prompt.");
            const draft = draftAccounts(events, active);
            const zip = new JSZip();
            const record = await reviewedDisclosures(events, active);
            if (!record)
              zip.file(
                "Preliminary.txt",
                "Synthetic preliminary draft. No disclosure checklist is recorded for this template. Assess the applicable framework and disclosures independently.",
              );
            if (fields.has("digital")) {
              const { instance, taxonomy, dictionary } = digitalAccounts(
                draft,
                events[0].eng,
              );
              zip.file("training.xbrl", instance);
              zip.file("training.xsd", taxonomy);
              zip.file("concepts.json", JSON.stringify(dictionary, null, 2));
            }

            const files = {
              ...(record
                ? {
                    "disclosures.json": new TextEncoder().encode(
                      JSON.stringify(record, null, 2),
                    ),
                  }
                : {}),
              "Draft accounts.docx": await accountsWord(draft),
              "Draft accounts.xlsx": await accountsWorkbook(draft),
              "Preparation.json": savePreparation(basis, active),
              "facts.json": new TextEncoder().encode(
                JSON.stringify(draft, null, 2),
              ),
            };
            const checks = await checkDraftFiles(events, draft, files);
            for (const [name, data] of Object.entries(files))
              zip.file(name, data);
            zip.file("Draft checks.json", JSON.stringify(checks, null, 2));
            await download(
              "Draft accounts.zip",
              await zip.generateAsync({ type: "uint8array" }),
            );
            say(
              `${checks.lines} lines and ${checks.notes} notes checked across Word, Excel and JSON. See Draft checks.json. The reviewed report has not changed.`,
            );
          }, "export");
        }}
      >
        <label>
          Reporting prompts
          <select
            value={template}
            disabled={busy}
            onChange={(e) => {
              set(e.target.value as typeof template);
              say("");
              stage(undefined);
            }}
          >
            {Object.keys(frameworks).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <StatementEditor
          key={template}
          draft={active}
          basis={basis}
          change={change}
          disabled={disabled || busy}
        />
        <label className="check">
          <input name="digital" type="checkbox" /> Include synthetic XBRL for
          two consecutive annual periods. Training taxonomy only. Check dates
          and mappings before use.
        </label>
        <button className="primary" disabled={disabled || busy}>
          Download draft accounts
        </button>
        {action === "export" && <p role="status">{msg}</p>}
      </form>
      <DraftCopies report={basis.report} events={events} />
      <Continuity {...{ events, actor, append, disabled }} />
      <DigitalCheck {...{ basis, events, actor, disabled, append }} />
      <DisclosureReview
        key={template}
        draft={active}
        {...{ events, actor, append, disabled, template }}
      />
    </>
  );
}
