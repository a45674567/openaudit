import type { Append } from "./audit";
import { digitalAccounts } from "./digital";
import { DisclosureReview } from "./disclosures-ui";
import { current } from "./core";
import { disclosureKey, disclosure } from "./disclosures";
import { useState, useMemo } from "react";
import {
  accountBasis,
  draftAccounts,
  frameworks,
  newPreparation,
  savePreparation,
  readPreparation,
  translate,
  type AccountBasis,
  type Preparation,
} from "./accounts-pack";
import { type Event } from "./core";
import { readiness } from "./audit";
import { sheet, download } from "./files";
import { accountsWord, accountsWorkbook } from "./accounts-export";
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
        <p>{result}</p>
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
            const { heads, approved } = current(events);
            const candidates = [...heads.values()]
              .flat()
              .filter(
                (e) =>
                  disclosure.safeParse(e.extensions?.[disclosureKey]).data
                    ?.template === template,
              );
            if (candidates.length) {
              const entry = candidates[0],
                record = disclosure.parse(entry.extensions![disclosureKey]);
              if (
                candidates.length !== 1 ||
                heads.get(entry.target)?.length !== 1 ||
                !approved.has(entry.id) ||
                readiness(events).invalid.has(entry.target) ||
                entry.payload.kind !== "paper" ||
                !entry.payload.ready ||
                record.report !== draft.report ||
                record.items.some((i) => i.status === "Outstanding")
              )
                throw Error(
                  "Resolve and independently review the disclosure record for this reporting revision.",
                );
              zip.file(
                "disclosures.json",
                JSON.stringify({ ...record, revision: entry.id }, null, 2),
              );
            }
            if (fields.has("digital")) {
              const { instance, taxonomy, dictionary } = digitalAccounts(
                draft,
                events[0].eng,
              );
              zip.file("training.xbrl", instance);
              zip.file("training.xsd", taxonomy);
              zip.file("concepts.json", JSON.stringify(dictionary, null, 2));
            }

            zip.file("Draft accounts.docx", await accountsWord(draft));
            zip.file("Draft accounts.xlsx", await accountsWorkbook(draft));
            zip.file("Preparation.json", savePreparation(basis, active));
            zip.file("facts.json", JSON.stringify(draft, null, 2));
            await download(
              "Draft accounts.zip",
              await zip.generateAsync({ type: "uint8array" }),
            );
            say(
              "Draft prepared separately. The reviewed report has not changed.",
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
      <DisclosureReview
        key={template}
        {...{ events, actor, append, disabled, template }}
      />
    </>
  );
}
