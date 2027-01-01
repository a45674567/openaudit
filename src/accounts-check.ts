import type Excel from "exceljs";
import { decimal, type Event } from "./core.ts";
import {
  accountBasis,
  draftAccounts,
  readPreparation,
  type AccountsDraft,
} from "./accounts-pack.ts";
import { accountsBook } from "./accounts-export.ts";
import { readWorkbook } from "./exchange.ts";
import { hash } from "./bytes.ts";
import { returned, type Difference, type ReturnRecord } from "./returned.ts";

function amount(c: Excel.Cell) {
  const v = c.value,
    s = String(v);
  if (
    !/^-?\d{1,48}(?:\.\d{1,2})?$/.test(s) ||
    (typeof v === "number" && Math.abs(v) >= 1e13)
  )
    throw Error(
      "Use plain AUD with up to two decimal places at " +
        c.fullAddress.sheetName +
        "!" +
        c.address +
        ". Use text for large amounts.",
    );
  const [whole, part = ""] = s.split(".");
  return BigInt(whole + part.padEnd(2, "0"));
}
const amounts: Record<string, string[]> = {
  Statements: ["E", "F"],
  Notes: ["D", "E", "F", "G"],
  Accounts: ["E", "F", "G", "H", "I"],
};
export function compareAccounts(d: AccountsDraft, book: Excel.Workbook) {
  const reference = accountsBook(d);
  const findings: Difference[] = [];
  let checks = 0;
  function check(
    c: Excel.Cell,
    rule: string,
    label: string,
    expected: string,
    observed = String(c.value ?? ""),
  ) {
    checks++;
    if (expected === observed) return;
    if (findings.length >= 500)
      throw Error(
        "More than 500 differences. Check the layout and baseline first.",
      );
    findings.push({
      cell: c.fullAddress.sheetName + "!" + c.address,
      check: rule,
      label,
      expected,
      observed,
      explanation: "",
    });
  }
  if (book.worksheets.length !== reference.worksheets.length)
    throw Error("Keep the five original worksheets.");
  for (const original of reference.worksheets) {
    const name = original.name,
      width = original.columnCount,
      sheet = book.getWorksheet(name);
    if (
      !sheet ||
      sheet.state !== "visible" ||
      sheet.hasMerges ||
      sheet.rowCount !== original.rowCount ||
      sheet.columnCount !== width ||
      sheet.columns.some((c) => c.hidden)
    )
      throw Error(
        "Keep the original rows and visible columns on " + name + ".",
      );
    // Replicas may enumerate the same source approvals in different order.
    // Keep every duplicate and only disregard order for a complete match.
    const firstReview = original.rowCount - d.reviewers.length + 1;
    function approvals(ws: Excel.Worksheet) {
      return JSON.stringify(
        d.reviewers.map((_, k) => ws.getCell(firstReview + k, 2).text).sort(),
      );
    }
    const sameReviews =
      name === "Sources" && approvals(original) === approvals(sheet);
    for (let i = 1; i <= original.rowCount; i++) {
      const row = sheet.getRow(i);
      if (row.hidden) throw Error("Unhide " + name + " row " + i + ".");
      const caption = original.getCell(
        (name === "Statements" || name === "Accounts"
          ? "C"
          : name === "Sources"
            ? "A"
            : "B") + i,
      ).text;
      for (let j = 1; j <= width; j++) {
        const c = row.getCell(j),
          v = c.value,
          ref = original.getCell(i, j);
        if (
          v != null &&
          ((typeof v !== "string" && typeof v !== "number") ||
            c.formula ||
            String(v).length > 10000)
        )
          throw Error(
            "Expected plain values at " +
              name +
              "!" +
              c.address +
              ". Remove formulas, links and rich content.",
          );
        const label =
          i === 1
            ? "Column heading"
            : caption + " · " + original.getCell(1, j).text;
        if (
          name === "Sources" &&
          j === 2 &&
          ([3, 4, 6, 7, 8].includes(i) || d.source.includes(ref.text)) &&
          v !== ref.value
        )
          throw Error(
            "Different reporting source or template at Sources!" +
              c.address +
              ". Use the current reviewed draft.",
          );
        const numeric = i > 1 && amounts[name]?.includes(c.address[0]);
        check(
          c,
          numeric ? "Reviewed amount" : "Draft comparison",
          label,
          sameReviews && j === 2 && i >= firstReview ? c.text : ref.text,
          numeric ? decimal(amount(c)) : String(v ?? ""),
        );
      }
    }
  }
  // Recalculate from the return, independently of the generator and any
  // declared zero differences on Sources. Group by trusted row identities.
  const s = book.getWorksheet("Statements")!,
    notes = book.getWorksheet("Notes")!,
    accounts = book.getWorksheet("Accounts")!;
  function cast(c: Excel.Cell, rule: string, label: string, expected: bigint) {
    check(c, rule, label, decimal(expected), decimal(amount(c)));
  }
  let row = 2;
  const lines = new Map(d.facts.filter((f) => f.note).map((f) => [f.note, f]));
  for (const n of d.notes) {
    const note = (col: string) => notes.getCell(col + (n.note + 1));
    const line = lines.get(n.note)!;
    let current = 0n,
      prior = 0n,
      adjustment = 0n;
    for (const a of n.accounts) {
      const cell = (col: string) => accounts.getCell(col + row);
      const now = amount(cell("G")),
        before = amount(cell("H")),
        delta = amount(cell("F"));
      cast(
        cell("G"),
        "Before plus adjustment",
        a.account,
        amount(cell("E")) + delta,
      );
      cast(cell("I"), "Account movement", a.account, now - before);
      current += now;
      prior += before;
      adjustment += delta;
      row++;
    }
    cast(note("D"), "Current account sum", n.caption, current);
    cast(note("E"), "Prior account sum", n.caption, prior);
    cast(note("G"), "Adjustment sum", n.caption, adjustment);
    cast(
      note("F"),
      "Note movement",
      n.caption,
      amount(note("D")) - amount(note("E")),
    );
    cast(
      s.getCell("E" + (line.line + 1)),
      "Current note tie",
      n.caption,
      amount(note("D")),
    );
    cast(
      s.getCell("F" + (line.line + 1)),
      "Prior note tie",
      n.caption,
      amount(note("E")),
    );
  }
  for (const col of ["E", "F"]) {
    const period = col === "E" ? "Current" : "Prior";
    const sections = new Map<string, bigint>();
    const totals = new Map<string, Excel.Cell>();
    for (const f of d.facts) {
      const cell = s.getCell(col + (f.line + 1));
      if (f.note) {
        const section = d.notes[f.note - 1].section;
        sections.set(section, (sections.get(section) ?? 0n) + amount(cell));
      } else totals.set(f.statement + "/" + f.label, cell);
    }
    const sum = (...names: string[]) =>
      names.reduce((a, n) => a + (sections.get(n) ?? 0n), 0n);
    function statement(title: string) {
      return (name: string, expected?: bigint, rule = "Cast") => {
        const cell = totals.get(title + "/" + name);
        if (!cell) throw Error("Missing " + name + " in " + title);
        if (expected !== undefined)
          cast(cell, rule, period + " · " + name, expected);
        return amount(cell);
      };
    }
    const income = statement("Profit or loss and other comprehensive income"),
      position = statement("Financial position"),
      equity = statement("Changes in equity"),
      flow = statement("Cash flows");
    const profit = income("Profit or loss", sum("Revenue") - sum("Expenses"));
    const result = income(
      "Total comprehensive income",
      profit + sum("Other comprehensive income"),
    );
    const assets = position(
      "Total assets",
      sum("Cash", "Other current assets", "Non-current assets"),
    );
    const liabilities = position(
      "Total liabilities",
      sum("Current liabilities", "Non-current liabilities"),
    );
    const movement = position(
      "Current period comprehensive income",
      result,
      "Income tie",
    );
    const closing = position("Total equity", sum("Equity") + movement);
    position("Total liabilities and equity", liabilities + closing);
    position("Total liabilities and equity", assets, "Balance sheet tie");
    const change = equity("Total comprehensive income", result, "Income tie");
    equity(
      "Closing equity",
      equity("Opening equity") + change + equity("Net owner transactions"),
    );
    equity("Closing equity", closing, "Equity tie");
    const net = flow(
      "Net movement in cash",
      flow("Operating cash flows") +
        flow("Investing cash flows") +
        flow("Financing cash flows") +
        flow("Exchange effects"),
    );
    flow("Closing cash", flow("Opening cash") + net);
    flow("Closing cash", sum("Cash"), "Cash tie");
    if (col === "F") {
      for (const [name, value] of [
        ["Opening equity", closing],
        ["Opening cash", sum("Cash")],
      ] as const) {
        const open = d.facts.find((f) => !f.note && f.label === name)!;
        cast(
          s.getCell("E" + (open.line + 1)),
          "Prior closing tie",
          name,
          value,
        );
      }
    }
  }
  return { checks, findings };
}

export async function checkReturn(
  events: Event[],
  baseline: File,
  file: File,
  actor: string,
) {
  const d = draftAccounts(
    events,
    await readPreparation(accountBasis(events), baseline),
  );
  const { book, digest } = await readWorkbook(file);
  const record = returned.parse({
    template: d.template,
    report: d.report,
    preparation: await hash(new Uint8Array(await baseline.arrayBuffer())),
    workbook: digest,
    file: file.name,
    checkedBy: actor,
    ...compareAccounts(d, book),
    cleared: [],
    previous: null,
    restart: false,
  });
  return { record, d, book };
}

// Rebuild the visible data only. Do not redistribute input objects, styles,
// hyperlinks, hidden content or any other parts from the returned archive.
export async function markReturn(
  d: AccountsDraft,
  book: Excel.Workbook,
  record: ReturnRecord,
) {
  record = returned.parse(record);
  const copy = accountsBook(d);
  for (const sheet of copy.worksheets) {
    const input = book.getWorksheet(sheet.name)!,
      width = sheet.columnCount;
    for (let i = 1; i <= sheet.rowCount; i++) {
      for (let j = 1; j <= width; j++) {
        const v = input.getCell(i, j).value;
        if (v != null && typeof v !== "string" && typeof v !== "number")
          throw Error("Unsupported return cell.");
        sheet.getCell(i, j).value = v;
      }
    }
  }
  return exceptionLog(copy, record);
}
export async function wordExceptions(record: ReturnRecord) {
  record = returned.parse(record);
  if (!record.word) throw Error("Expected a Word comparison.");
  return exceptionLog(new (await import("exceljs")).default.Workbook(), record);
}
async function exceptionLog(copy: Excel.Workbook, record: ReturnRecord) {
  const log = copy.addWorksheet("Exceptions", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  log.columns = [
    "Status",
    record.word ? "Location" : "Cell",
    "Check",
    "Item",
    "Expected",
    "Returned",
    "Explanation",
    record.word ? "Word SHA-256" : "Workbook SHA-256",
    "Preparation SHA-256",
    "Checked by",
    "Reporting revision",
  ].map((header, i) => ({
    header,
    width: [19, 22, 27, 40, 32, 32, 52, 68, 68, 24, 40][i],
    style: { alignment: { vertical: "top", wrapText: true } },
  }));
  log.getRow(1).font = { bold: true };
  const refs = [
    record.word ?? record.workbook,
    record.preparation,
    record.checkedBy,
    record.report,
  ];
  if (!record.findings.length)
    log.addRow([
      "No differences",
      null,
      record.checks + " checks",
      null,
      null,
      null,
      null,
      ...refs,
    ]);
  for (const f of record.findings) {
    if (!record.word) {
      const [sheet, addr] = f.cell.split("!");
      const cell = copy.getWorksheet(sheet)!.getCell(addr);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFFDC86" },
      };
      cell.note = [
        cell.note,
        f.check +
          " · " +
          (f.explanation || "Open") +
          " · Expected " +
          f.expected,
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 32000);
    }
    log.addRow([
      f.explanation ? "Explained" : "Open",
      record.word ? f.cell : { text: f.cell, hyperlink: "#" + f.cell },
      f.check,
      f.label,
      f.expected,
      f.observed,
      f.explanation,
      ...refs,
    ]);
  }
  for (const f of record.cleared)
    log.addRow([
      "No longer seen",
      f.cell,
      f.check,
      f.label,
      f.expected,
      f.observed,
      f.explanation,
      ...refs,
    ]);
  return new Uint8Array(await copy.xlsx.writeBuffer());
}
