import { linkRows } from "./financial.ts";
import Excel from "exceljs";
import { current, event, isFrozen, type Event } from "./core.ts";
import { hash } from "./bytes.ts";

export const headers = [
  "Engagement",
  "Workpaper ID",
  "Revision",
  "Title",
  "Results",
  "Conclusion",
  "Check",
];
export const formula = (row: number) =>
  "IF(COUNTA(E" + row + ":F" + row + ')=2,"Review","Incomplete")';
export const exchangeKey = "org.openaudit.excel";
function editable(events: Event[]) {
  if (!events.length || isFrozen(events)) return [];
  const { heads, approved } = current(events);
  return [...heads.values()].flatMap((g) => {
    const v = g[0],
      p = v.payload;
    return g.length === 1 &&
      p.kind === "paper" &&
      !p.ready &&
      !approved.has(v.id)
      ? [{ v, p }]
      : [];
  });
}
export function addExchange(book: Excel.Workbook, events: Event[]) {
  addBalances(book, events);
  const papers = editable(events);
  if (!papers.length) return;
  const ws = book.addWorksheet("Updates", {
    views: [{ state: "frozen", ySplit: 1, xSplit: 0 }],
  });
  ws.columns = headers.map((header, i) => ({
    header,
    width: i < 3 ? 16 : i === 6 ? 18 : 42,
  }));
  ws.getRow(1).eachCell((c) => {
    c.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF16334B" },
    };
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
  });
  for (const { v, p } of papers) {
    const row = ws.addRow([
      v.eng,
      v.target,
      v.id,
      p.title,
      p.result,
      p.conclusion,
    ]);
    row.height = 50;
    for (const i of [4, 5, 6]) {
      const c = row.getCell(i);
      c.alignment = { wrapText: true, vertical: "top" };
      if (i !== 4) {
        c.numFmt = "@";
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFE1F1FF" },
        };
      }
    }
    row.getCell(7).value = {
      formula: formula(row.number),
      result: p.result && p.conclusion ? "Review" : "Incomplete",
    };
  }
}
// Bound the ZIP directory before asking the spreadsheet library to inflate it.
// Ordinary PDF links are allowed elsewhere in the evidence workbook.
function checkPackage(bytes: ArrayBuffer) {
  const view = new DataView(bytes);
  const word = (i: number) => view.getUint16(i, true),
    long = (i: number) => view.getUint32(i, true);
  let end = bytes.byteLength - 22;
  if (
    end < 0 ||
    long(end) !== 0x06054b50 ||
    word(end + 20) !== 0 ||
    word(end + 4) ||
    word(end + 6) ||
    word(end + 10) > 2500
  )
    throw Error("Expected a standard XLSX workbook.");
  let pos = long(end + 16),
    size = 0;
  const names = new Set<string>();
  for (let i = 0; i < word(end + 10); i++) {
    if (
      long(pos) !== 0x02014b50 ||
      word(pos + 8) & 1 ||
      ![0, 8].includes(word(pos + 10))
    )
      throw Error("Unsupported workbook archive.");
    const n = word(pos + 28),
      path = new TextDecoder()
        .decode(new Uint8Array(bytes, pos + 46, n))
        .toLowerCase();
    if (
      path.includes("..") ||
      path.includes("\\") ||
      names.has(path) ||
      /vbaproject|externallinks|activex|embeddings|connections\.xml|macrosheets/.test(
        path,
      )
    )
      throw Error(
        "Use the original macro-free workbook without linked workbooks.",
      );
    names.add(path);
    size += long(pos + 24);
    if (size > 64000000) throw Error("Expanded workbook exceeds 64 MB.");
    pos += 46 + n + word(pos + 30) + word(pos + 32);
  }
  if (pos !== end || !names.has("xl/workbook.xml"))
    throw Error("Invalid workbook.");
}
export function changes(
  book: Excel.Workbook,
  events: Event[],
  by: string,
  digest: string,
) {
  validateLinks(book, events);
  const candidates = editable(events);
  const known = new Map(candidates.map((c) => [c.v.target, c]));
  const ws = book.getWorksheet("Updates");
  if (
    !ws ||
    ws.state !== "visible" ||
    ws.rowCount < 2 ||
    ws.rowCount !== known.size + 1 ||
    ws.columnCount !== 7 ||
    ws.hasMerges
  )
    throw Error(
      "Re-export the current file with editable drafts. Keep all Updates rows and columns.",
    );
  function plain(row: Excel.Row, i: number) {
    const v = row.getCell(i).value;
    if (v == null) return "";
    if (
      typeof v !== "string" ||
      v.length > 10000 ||
      (/^[\s]*[=+@]/.test(v) && i >= 5)
    )
      throw Error("Expected plain text in " + row.getCell(i).address);
    return v;
  }
  if (headers.some((s, i) => plain(ws.getRow(1), i + 1) !== s))
    throw Error("Unexpected Updates headings.");
  const result: Event[] = [];
  for (let i = 2; i <= ws.rowCount; i++) {
    const row = ws.getRow(i),
      id = plain(row, 2),
      prior = known.get(id);
    if (
      !prior ||
      row.hidden ||
      prior.v.eng !== plain(row, 1) ||
      prior.v.id !== plain(row, 3) ||
      prior.p.title !== plain(row, 4)
    )
      throw Error(
        "Wrong engagement, duplicate or stale workpaper at row " +
          i +
          ". Export again.",
      );
    known.delete(id);
    if (row.getCell(7).formula !== formula(i))
      throw Error("Unexpected check formula at G" + i);
    const text = plain(row, 5),
      conclusion = plain(row, 6);
    if (prior.p.result === text && prior.p.conclusion === conclusion) continue;
    const e = event(
      prior.v.eng,
      { ...prior.p, result: text, conclusion, ready: false },
      id,
      [prior.v.id],
      by,
    );
    e.extensions = {
      ...prior.v.extensions,
      [exchangeKey]: { sha256: digest, row: i },
    };
    result.push(e);
  }
  if (!result.length) throw Error("No changed draft results or conclusions.");
  return result;
}
export async function importExchange(file: File, events: Event[], by: string) {
  if (file.size > 10000000 || !file.name.toLowerCase().endsWith(".xlsx"))
    throw Error("Choose a macro-free XLSX file up to 10 MB.");
  const raw = await file.arrayBuffer();
  checkPackage(raw);
  const book = new Excel.Workbook();
  await book.xlsx.load(raw);
  return changes(book, events, by, await hash(new Uint8Array(raw)));
}

// A macro-free refresh builds a new file from reviewed sources. Never patch user-supplied formulas.
const balanceHeaders = [
  "Engagement",
  "Lead revision",
  "SHA-256",
  "Account",
  "Caption",
  "Unadjusted",
  "Journal",
  "Adjusted",
  "Comparative",
  "Entries",
  "Sources",
  "Reviewed by",
];
function addBalances(book: Excel.Workbook, events: Event[]) {
  const rows = linkRows(events);
  if (!rows.length) return;
  const ws = book.addWorksheet("Linked balances", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  ws.columns = balanceHeaders.map((header) => ({ header, width: 22 }));
  ws.getRow(1).font = { bold: true };
  for (const row of rows) ws.addRow(row);
}
export function validateLinks(book: Excel.Workbook, events: Event[]) {
  const ws = book.getWorksheet("Linked balances"),
    rows = linkRows(events);
  if (!ws && !rows.length) return;
  const expected = [balanceHeaders, ...rows];
  if (
    !ws ||
    !rows.length ||
    ws.rowCount !== expected.length ||
    ws.columnCount !== balanceHeaders.length ||
    ws.state !== "visible" ||
    ws.hasMerges ||
    ws.columns.some((c) => c.hidden) ||
    expected.some(
      (row, i) =>
        ws.getRow(i + 1).hidden ||
        row.some(
          (value, j) => (ws.getCell(i + 1, j + 1).value ?? "") !== value,
        ),
    )
  )
    throw Error(
      "Missing, edited or stale linked balances. Refresh from reviewed sources.",
    );
}
export async function refreshOffice(events: Event[]) {
  const book = new Excel.Workbook();
  addExchange(book, events);
  if (!book.worksheets.length)
    throw Error("Add a reviewed schedule or draft first.");
  return new Uint8Array(await book.xlsx.writeBuffer());
}

export async function checkOfficeExport(file: File, events: Event[]) {
  if (file.size > 10000000 || !file.name.toLowerCase().endsWith(".xlsx"))
    throw Error("Choose a macro-free XLSX up to 10 MB.");
  if (!linkRows(events).length)
    throw Error("No current reviewed balances. Reassess the sources first.");
  const raw = await file.arrayBuffer();
  checkPackage(raw);
  const book = new Excel.Workbook();
  await book.xlsx.load(raw);
  validateLinks(book, events);
  return {
    count: book.getWorksheet("Linked balances")!.rowCount - 1,
    digest: await hash(new Uint8Array(raw)),
  };
}
