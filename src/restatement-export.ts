import type Excel from "exceljs";
import type { Comparison } from "./continuity.ts";
import { reconcile, type Change, type Row } from "./restatement.ts";
function describe(side: Row["previous"]) {
  if (!side) return "Missing";
  return [
    side.line && "Line " + side.line,
    side.note && "Note " + side.note,
    side.mapping?.section,
    side.mapping?.caption,
  ]
    .filter(Boolean)
    .join(" · ");
}
export async function scheduleWorkbook(data: Comparison, entries: Change[]) {
  const report = reconcile(data, entries);
  const book = new (await import("exceljs")).default.Workbook();
  function tab(name: string, headers: string[], widths: number[]) {
    const s = book.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1 }],
      pageSetup: {
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    s.columns = headers.map((header, i) => ({
      header,
      width: widths[i],
      style: { alignment: { vertical: "top", wrapText: true } },
    }));
    s.autoFilter = { from: "A1", to: { row: 1, column: headers.length } };
    s.headerFooter.oddFooter =
      "&LSynthetic comparative schedule · AUD&RPage &P of &N";
    const heading = s.getRow(1);
    heading.height = 32;
    heading.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF234D6B" },
      };
    });
    return s;
  }
  const summary = tab("Sources", ["Field", "Value"], [28, 98]);
  summary.addRows([
    [
      "Scope",
      "Synthetic comparative schedule only. Check the entity, original statements, evidence and each adjustment independently.",
    ],
    ["Entity", data.current.entity],
    ["Link", data.link],
    ["Open accounts", report.openAccounts],
    ["Open statement lines", report.openStatements],
    ["Prior snapshot", data.file],
    ["Prior SHA-256", data.fileHash],
    [
      "Amounts",
      "AUD decimal text. Account debits are positive. A missing amount uses zero in the calculation only after an explicit explanation.",
    ],
    [
      "Statement effects",
      "References only. Never add statement totals to account postings.",
    ],
  ]);
  for (const b of [data.prior, data.current]) {
    summary.addRows([
      [b.period + " engagement", b.engagement],
      [b.period + " report", b.report],
      [b.period + " financial sources", b.source.join(" · ")],
      [b.period + " trial SHA-256", b.sourceHash],
    ]);
  }
  const accounts = tab(
    "Account reconciliation",
    [
      "Account",
      "Previous AUD",
      "Restated by",
      "Reclassified by",
      "Adjusted AUD",
      "Comparative AUD",
      "Residual AUD",
      "Status",
      "Posting references",
      "Explanation references",
    ],
    [20, 20, 20, 20, 20, 20, 20, 18, 38, 38],
  );
  // Store literal text, including formula-like evidence references and leading zero codes.
  for (const a of report.accounts)
    accounts.addRow([
      a.account,
      a.previous ?? "Missing",
      a.restated,
      a.reclassified,
      a.adjusted,
      a.comparative ?? "Missing",
      a.residual,
      a.open ? "Open" : "Reconciled",
      a.references.join(", "),
      a.explanations.join(", "),
    ]);
  const changes = tab(
    "Adjustments",
    ["Reference", "Type", "Reason", "Evidence"],
    [21, 23, 68, 44],
  );
  const lines = tab(
    "Postings",
    ["Reference", "Account", "Signed AUD"],
    [30, 29, 26],
  );
  for (const entry of report.entries) {
    changes.addRow([entry.reference, entry.type, entry.reason, entry.evidence]);
    for (const l of entry.lines)
      lines.addRow([entry.reference, l.account, l.amount]);
  }
  const impacts = tab(
    "Presentation",
    [
      "Group",
      "Line or account",
      "Change",
      "Previous AUD",
      "Comparative AUD",
      "Previous source",
      "Comparative source",
      "Explanation references",
    ],
    [36, 35, 28, 20, 20, 39, 39, 30],
  );
  for (const { row: r, references } of report.effects)
    impacts.addRow([
      r.group,
      r.label,
      r.status,
      r.previous?.amount ?? "Missing",
      r.comparative?.amount ?? "Missing",
      describe(r.previous),
      describe(r.comparative),
      references.join(", ") || "Open",
    ]);
  return new Uint8Array(await book.xlsx.writeBuffer());
}
