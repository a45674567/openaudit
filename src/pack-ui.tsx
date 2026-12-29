import type { Append } from "./audit";
import { digitalAccounts } from "./digital";
import { DisclosureReview } from "./disclosures-ui";
import { current } from "./core";
import { disclosureKey, disclosure } from "./disclosures";
import { useState } from "react";
import { draftAccounts, frameworks, translate } from "./accounts-pack";
import { type Event } from "./core";
import { readiness } from "./audit";
import { sheet, download } from "./files";
import { wordDraft } from "./word";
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
export function AccountsPack({
  append,
  events,
  actor,
  disabled,
}: {
  events: Event[];
  append: Append;
  actor: string;
  disabled: boolean;
}) {
  const [template, set] = useState<keyof typeof frameworks>(
      "Company · AASB 1060",
    ),
    [msg, say] = useState("");
  const reviewed = readiness(events).reporting.status === "Reviewed";
  return (
    <details className="group">
      <summary>Financial statement preparation</summary>
      <p>
        Generate separate synthetic draft accounts using reviewed figures. The
        pack contains four statements, policies, caption notes, source links and
        local JSON facts. The prompts are illustrative. Check all applicable
        disclosures independently.
      </p>
      {!reviewed ? (
        <p>Complete independent reporting review first.</p>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            try {
              const draft = draftAccounts(events, {
                template,
                preparer: actor,
                policies: fields.getAll("policy").map(String),
              });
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
              const doc = await wordDraft((para) => {
                const lines = [
                  para(draft.scope, 30, true),
                  para(
                    draft.template + " · " + draft.period + " · AUD · " + actor,
                  ),
                  para("Current / prior"),
                ];
                let section = "";
                for (const f of draft.facts) {
                  if (section !== f.statement)
                    lines.push(para((section = f.statement), 26, true));
                  lines.push(
                    para(
                      f.label + "    " + f.current + " / " + f.prior,
                      21,
                      f.total,
                    ),
                  );
                }
                for (const p of draft.policies)
                  lines.push(para(p.title, 24, true), para(p.text));
                for (const n of draft.notes)
                  lines.push(
                    para("Note " + n.note + " · " + n.caption, 24, true),
                    para(n.current + " / " + n.prior),
                    ...n.accounts.map((a) =>
                      para(
                        "Account " +
                          a.account +
                          " · entries " +
                          (a.entries.join(", ") || "none"),
                      ),
                    ),
                  );
                lines.push(para("Reporting source " + draft.report));
                return lines;
              });
              zip.file("Draft accounts.docx", doc);
              zip.file("facts.json", JSON.stringify(draft, null, 2));
              await download(
                "Draft accounts.zip",
                await zip.generateAsync({ type: "uint8array" }),
              );
              say(
                "Draft prepared separately. The reviewed report has not changed.",
              );
            } catch (e) {
              say(String(e));
            }
          }}
        >
          <label>
            Reporting prompts
            <select
              value={template}
              onChange={(e) => set(e.target.value as typeof template)}
            >
              {Object.keys(frameworks).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {frameworks[template].map((t) => (
            <label key={t}>
              {t}
              <textarea name="policy" maxLength={2000} required />
            </label>
          ))}
          <label className="check">
            <input name="digital" type="checkbox" /> Include synthetic XBRL for
            two consecutive annual periods. Training taxonomy only. Check dates
            and mappings before use.
          </label>
          <button disabled={disabled}>Download draft accounts</button>
        </form>
      )}
      {reviewed && (
        <DisclosureReview
          key={template}
          {...{ events, actor, append, disabled, template }}
        />
      )}
      <p role="status">{msg}</p>
    </details>
  );
}
