import type Excel from "exceljs";
import { current, type Event } from "./core.ts";
import { financialAt, financialSources, sourceRows } from "./financial.ts";
import { basisSchema } from "./verification.ts";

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
export function writeBalances(book: Excel.Workbook, rows: string[][]) {
  if (!rows.length) return;
  const ws = book.addWorksheet("Linked balances", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  ws.columns = balanceHeaders.map((header) => ({ header, width: 22 }));
  ws.getRow(1).font = { bold: true };
  for (const row of rows) ws.addRow(row);
}
export function verifyBalances(book: Excel.Workbook, rows: string[][]) {
  const ws = book.getWorksheet("Linked balances");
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

const columns = [
  "Account",
  "Caption",
  "Adjusted AUD",
  "Comparative AUD",
  "Review note",
  "Schedule",
  "Previous sources",
];
const refs = ["D", "E", "H", "I"];
const link = (row: number, col: number) =>
  "'Linked balances'!" + refs[col] + row;
type Review = {
  engagement: string;
  schedule: string;
  basis: string;
  next: string;
  stale: boolean;
  notes: Map<string, string>;
  changes: { before: string[]; after: string[] }[];
};

// Resolve every revision in the pinned set. An unrelated or parallel version
// of the same schedule cannot be used to refresh the workbook backwards.
function ancestor(old: string, id: string, byId: Map<string, Event>) {
  const head = byId.get(id);
  if (!head) return false;
  const todo = [id],
    seen = new Set<string>();
  while (todo.length) {
    const next = todo.pop()!;
    if (seen.has(next)) continue;
    seen.add(next);
    const e = byId.get(next);
    if (
      !e ||
      e.eng !== head.eng ||
      e.target !== head.target ||
      e.payload.kind !== head.payload.kind
    )
      continue;
    if (next === old) return true;
    todo.push(...e.parents);
  }
  return false;
}
function note(value: Excel.CellValue) {
  if (value == null) return "";
  if (
    typeof value !== "string" ||
    value.length > 2000 ||
    /^\s*[=+@-]/.test(value) ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
  )
    throw Error(
      "Use plain review notes of up to 2,000 characters. Avoid formula prefixes.",
    );
  return value;
}
export function inspectReview(book: Excel.Workbook, events: Event[]): Review {
  const ws = book.getWorksheet("Balance review"),
    data = book.getWorksheet("Linked balances");
  if (
    !ws ||
    !data ||
    book.worksheets.length !== 2 ||
    ws.state !== "visible" ||
    ws.hasMerges ||
    ws.rowCount < 2 ||
    ws.columnCount !== columns.length ||
    ws.columns.some((c) => c.hidden) ||
    ws.getRow(1).hidden ||
    columns.some((v, i) => ws.getCell(1, i + 1).value !== v)
  )
    throw Error(
      "Use an original balance review workbook with both sheets and all columns visible.",
    );
  const engagement = events[0]?.eng;
  if (!engagement || data.getCell("A2").value !== engagement)
    throw Error("Wrong engagement.");
  const ids = new Map(events.map((e) => [e.id, e]));
  const { approved } = current(events);
  function basis(value: Excel.CellValue) {
    const parsed = basisSchema.safeParse(
      typeof value === "string" ? value.split(", ") : [],
    );
    if (
      !parsed.success ||
      !parsed.data.every(
        (id) => ids.get(id)?.eng === engagement && approved.has(id),
      )
    )
      throw Error("Missing or unreviewed source revisions.");
    return parsed.data;
  }
  const old = basis(data.getCell("K2").value);
  const schedule = ids.get(old[1])!.target;
  const source = financialSources(events).find(
    (s) => ids.get(s.id)?.target === schedule,
  );
  if (!source) throw Error("This schedule has no current reviewed balances.");
  function follows(previous: string[], next: string[]) {
    if (
      previous.length > next.length ||
      previous.some((id, i) => !ancestor(id, next[i], ids))
    )
      throw Error("Source revisions do not follow this schedule's history.");
  }
  follows(old, source.basis);
  const previous = ws.getCell("G2").value;
  if (previous !== "Original") {
    if (previous === old.join(", ")) throw Error("Repeated source revision.");
    const prior = basis(previous);
    follows(prior, old);
    financialAt(events, prior, ids);
  }
  const saved = financialAt(events, old, ids);
  const rows = sourceRows(engagement, saved);
  verifyBalances(book, rows);
  const latest = sourceRows(engagement, source);
  const after = new Map(latest.map((r) => [r[3], r]));
  if (
    ws.rowCount !== rows.length + 1 ||
    rows.length !== latest.length ||
    after.size !== latest.length
  )
    throw Error(
      "Account list changed. Start a new review and reconcile notes manually.",
    );
  const notes = new Map<string, string>(),
    changes: Review["changes"] = [];
  for (const [i, before] of rows.entries()) {
    const row = ws.getRow(i + 2),
      account = before[3],
      now = after.get(account);
    if (
      !now ||
      notes.has(account) ||
      row.hidden ||
      row.getCell(6).value !== schedule ||
      row.getCell(7).value !== previous
    )
      throw Error(
        "Account list or review identifiers changed. Check the source workbook.",
      );
    for (const [j, col] of refs.entries()) {
      const cell = row.getCell(j + 1);
      if (
        cell.formula !== link(row.number, j) ||
        cell.result !== data.getCell(col + row.number).value
      )
        throw Error(
          "Check the formula and recalculate " +
            cell.address +
            " in Balance review.",
        );
    }
    notes.set(account, note(row.getCell(5).value));
    if (before.slice(4, 10).some((v, k) => v !== now[k + 4]))
      changes.push({ before, after: now });
  }
  return {
    engagement,
    schedule,
    basis: old.join(", "),
    next: source.basis.join(", "),
    stale: old.join(", ") !== source.basis.join(", "),
    notes,
    changes,
  };
}

export async function reviewWorkbook(
  events: Event[],
  lead: string,
  review?: Review,
) {
  const source = financialSources(events).find((s) => s.id === lead);
  const schedule = events.find((e) => e.id === lead)?.target;
  if (!source || !schedule) throw Error("Choose a current reviewed schedule.");
  const engagement = events[0].eng;
  if (review) {
    if (!review.stale) throw Error("The workbook is already current.");
    if (
      review.next !== source.basis.join(", ") ||
      review.schedule !== schedule ||
      review.engagement !== engagement
    )
      throw Error("The reviewed source changed. Inspect the workbook again.");
  }
  const book = new (await import("exceljs")).default.Workbook();
  const ws = book.addWorksheet("Balance review", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const rows = sourceRows(engagement, source);
  writeBalances(book, rows);
  ws.columns = columns.map((header, i) => ({
    header,
    width: [17, 30, 21, 23, 46, 24, 30][i],
  }));
  ws.getRow(1).height = 24;
  ws.getRow(1).eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF16334B" },
    };
  });
  for (const [i, sourceRow] of rows.entries()) {
    const row = ws.addRow([
      ...refs.map((_, j) => ({
        formula: link(i + 2, j),
        result: sourceRow[[3, 4, 7, 8][j]],
      })),
      note(review?.notes.get(sourceRow[3])),
      schedule,
      review?.basis ?? "Original",
    ]);
    row.height = 35;
    const cell = row.getCell(5);
    cell.numFmt = "@";
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE1F1FF" },
    };
    cell.alignment = { wrapText: true, vertical: "top" };
  }
  book.calcProperties.fullCalcOnLoad = true;
  return new Uint8Array(await book.xlsx.writeBuffer());
}
