import { useState } from "react";
import { combineEntities, columns } from "./organisation";
import { download, sheet } from "./files";
import { hash } from "./bytes";
import Papa from "papaparse";
import JSZip from "jszip";
import { paper } from "./pilot";
import type { Append } from "./audit";
import { binderKey } from "./accounts";
type Result = ReturnType<typeof combineEntities> & {
  source: string;
  digest: string;
  reserve: string;
};
export function Consolidation({
  append,
  disabled,
}: {
  append: Append;
  disabled: boolean;
}) {
  const [data, set] = useState<Result>(),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  return (
    <details className="group">
      <summary>Prepare group trial balance</summary>
      <p>
        Combine balanced entities, then post balanced AUD eliminations. Use
        signed decimals, positive AUD per unit and one currency per entity.
        Choose Closing, Average, Historical or Elimination per line. Only
        eliminations use journal IDs. Review translation differences before
        export.
      </p>
      <code style={{ overflowWrap: "anywhere" }}>{columns.join(",")}</code>
      <form
        onChange={() => set(undefined)}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          set(undefined);
          say("");
          wait(true);
          try {
            const file = f.get("listing") as File,
              reserve = String(f.get("reserve")).trim();
            set({
              ...combineEntities(await sheet(file), reserve),
              source: file.name,
              digest: await hash(new Uint8Array(await file.arrayBuffer())),
              reserve,
            });
          } catch (e) {
            say(String(e));
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Translation reserve account
          <input required disabled={busy} name="reserve" defaultValue="3999" />
        </label>
        <label>
          Component mapping and eliminations
          <input
            name="listing"
            disabled={busy}
            required
            type="file"
            accept=".csv,.xlsx"
          />
        </label>
        <button disabled={busy}>Calculate group balances</button>
      </form>
      {data && (
        <>
          <p>
            {data.components} components · {data.journals} elimination{" "}
            {data.journals === 1 ? "journal" : "journals"}· {data.rows.length}{" "}
            accounts
          </p>
          {data.detail
            .filter((v) => v.basis === "Translation reserve")
            .map((v) => (
              <p key={v.entity}>
                Translation reserve · {v.entity} · {v.opening} → {v.closing}
              </p>
            ))}
          <div className="ledger">
            <table>
              <thead>
                <tr>
                  <th>Group account</th>
                  <th>Opening AUD</th>
                  <th>Closing AUD</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((v) => (
                  <tr key={v.account}>
                    <td>{v.account}</td>
                    <td>{v.opening}</td>
                    <td>{v.closing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="oaTools">
            <button
              disabled={disabled}
              onClick={async () => {
                const zip = new JSZip();
                zip.file("trial.csv", Papa.unparse(data.rows));
                zip.file("conversion.csv", Papa.unparse(data.detail));
                zip.file("group.json", JSON.stringify(data, null, 2));
                await download(
                  "Group trial.zip",
                  await zip.generateAsync({ type: "uint8array" }),
                );
              }}
            >
              Download consolidated trial
            </button>
            <button
              disabled={disabled}
              onClick={() =>
                append(
                  {
                    ...paper(
                      "Group translation and elimination review",
                      "Reperform exchange rates, group mapping and intragroup eliminations. Inspect each reserve.",
                      "ASA 600",
                    ),
                    result:
                      data.source +
                      " · " +
                      data.digest +
                      "\n" +
                      data.components +
                      " components · " +
                      data.journals +
                      (data.journals === 1
                        ? " elimination journal\n"
                        : " elimination journals\n") +
                      data.detail
                        .filter((v) => v.basis === "Translation reserve")
                        .map((v) => v.entity + " · " + v.closing)
                        .join("\n")
                        .slice(0, 8000),
                  },
                  undefined,
                  [],
                  () => say("Group review draft saved."),
                  [],
                  { [binderKey]: "Group" },
                )
              }
            >
              Save group review draft
            </button>
          </div>
        </>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
