import { statementRows, type GroupStatements } from "./group-statements.ts";
import { hash } from "./bytes.ts";
import { parseTrial } from "./balance.ts";
import { parseAdjustments } from "./group.ts";
import { combineEntities, type GroupPreparation } from "./organisation.ts";
import { readWorkbook } from "./exchange.ts";
import Papa from "papaparse";
import JSZip from "jszip";

export type Calculation = ReturnType<typeof combineEntities> & {
  statements?: GroupStatements;
};
// Avoid hidden or calculated rows and avoid converting exact decimal text
// through the workbook's display format.
export async function groupListing(file: File) {
  if (file.size > 10000000) throw Error("Maximum group listing size is 10 MB.");
  const source = file.name;
  if (file.name.toLowerCase().endsWith(".csv")) {
    const raw = new Uint8Array(await file.arrayBuffer());
    const csv = Papa.parse<string[]>(
      new TextDecoder("utf-8", { fatal: true }).decode(raw),
      { skipEmptyLines: true, delimiter: "," },
    );
    if (csv.errors.length) throw Error(csv.errors[0].message);
    return { source, digest: await hash(raw), rows: csv.data };
  }
  const { book, digest } = await readWorkbook(file);
  const ws = book.worksheets[0];
  if (
    book.worksheets.length !== 1 ||
    ws.state !== "visible" ||
    ws.hasMerges ||
    !ws.rowCount ||
    !ws.columnCount ||
    ws.rowCount > 50001 ||
    ws.columnCount > 11 ||
    ws.columns.some((c) => c.hidden)
  )
    throw Error(
      "Use a single visible worksheet with no merged or hidden cells.",
    );
  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row) => {
    if (row.hidden) throw Error("Unhide all group listing rows.");
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (c, i) => {
      const v = c.value;
      if (
        v != null &&
        typeof v !== "string" &&
        (typeof v !== "number" || Math.abs(v) >= 1e13 || !Number.isFinite(v))
      )
        throw Error(
          "Use plain values at " + c.address + ". Enter large figures as text.",
        );
      cells[i - 1] = String(v ?? "");
    });
    rows.push(cells);
  });
  return { source, digest, rows };
}

function csv(rows: object[]) {
  return Papa.unparse(rows);
}
function read(text: string) {
  return Papa.parse<string[]>(text, { delimiter: "," }).data;
}
async function metadata(source: string, text: string) {
  return { source, hash: await hash(new TextEncoder().encode(text)) };
}
// The browser handoff uses exactly the same bytes as a manual import from
// the ZIP. Files contain group-chart AUD balances before eliminations.
export async function groupFiles(result: Calculation) {
  if (result.exceptions)
    throw Error("Resolve the group differences before using these balances.");
  const components = await Promise.all(
    result.trials.map(async (t) => {
      const text = csv(t.rows),
        source = t.code + ".csv";
      return {
        code: t.code,
        name: t.entity,
        text,
        data: {
          ...(await metadata(source, text)),
          trial: parseTrial(read(text)),
        },
      };
    }),
  );
  const text = result.adjustments.length ? csv(result.adjustments) : "";
  const adjustments = text
    ? {
        ...(await metadata("adjustments.csv", text)),
        lines: parseAdjustments(read(text)),
      }
    : null;
  return { components, adjustments, text };
}
export async function groupArchive(
  record: GroupPreparation,
  result: Calculation,
) {
  const zip = new JSZip();
  zip.file("conversion.csv", csv(result.detail));
  zip.file("translation.csv", csv(result.translation));
  if (result.matches.length) zip.file("intercompany.csv", csv(result.matches));
  if (result.comparison.length)
    zip.file("comparison.csv", csv(result.comparison));
  const snapshot = { ...record, ...result };
  if (result.exceptions) delete snapshot.statements;
  zip.file("group.json", JSON.stringify(snapshot, null, 2));
  if (result.statements) {
    const s = result.statements;
    zip.file("statement-checks.csv", csv(s.checks));
    zip.file("statement-movements.csv", csv(s.movements));
    if (!result.exceptions) {
      zip.file("statements.csv", csv(statementRows(s)));
      zip.file("statement-sources.csv", csv(s.sources));
    }
  }
  if (!result.exceptions) {
    const { components, adjustments, text } = await groupFiles(result);
    zip.file("trial.csv", csv(result.rows));
    zip.file(
      "component-map.csv",
      csv(
        components.map((c) => ({
          code: c.code,
          entity: c.name,
          sha256: c.data.hash,
        })),
      ),
    );
    components.forEach((c) => zip.file("components/" + c.data.source, c.text));
    if (adjustments) zip.file(adjustments.source, text);
  } else
    zip.file(
      "Exceptions.txt",
      "Unresolved group differences. Inspect the intercompany, trial and applicable statement checks and rerun with corrected sources.",
    );
  return zip.generateAsync({ type: "uint8array" });
}
