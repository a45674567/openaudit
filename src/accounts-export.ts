import Excel from "exceljs";
import type { AccountsDraft } from "./accounts-pack.ts";
import { wordDraft } from "./word.ts";

export function accountsBook(d: AccountsDraft) {
  const book = new Excel.Workbook();
  function tab(title: string, headers: string[], widths: number[]) {
    const sheet = book.addWorksheet(title, {
      views: [{ state: "frozen", ySplit: 1 }],
      pageSetup: {
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    sheet.columns = headers.map((header, i) => ({
      header,
      width: widths[i],
      style: { alignment: { vertical: "top", wrapText: true } },
    }));
    sheet.headerFooter.oddFooter =
      "&LScenario · Synthetic draft only&RPage &P of &N";
    sheet.autoFilter = { from: "A1", to: { row: 1, column: headers.length } };
    const row = sheet.getRow(1);
    row.height = 32;
    row.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF234D6B" },
      };
    });
    return sheet;
  }
  // AUD amounts are exact decimal text. Never interpret authored text as a formula.
  const statements = tab(
    "Statements",
    ["Statement", "Line", "Caption", "Note", "Current AUD", "Prior AUD"],
    [38, 10, 40, 10, 19, 19],
  );
  for (const f of d.facts) {
    const row = statements.addRow([
      f.statement,
      f.line,
      f.label,
      f.note,
      f.current,
      f.prior,
    ]);
    if (f.total)
      row.eachCell((c) => {
        c.font = { bold: true };
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFE2EDF5" },
        };
      });
  }
  const policies = tab(
    "Policies",
    ["Policy", "Topic", "Wording"],
    [10, 44, 86],
  );
  d.policies.forEach((p, i) => policies.addRow([i + 1, p.title, p.text]));
  const notes = tab(
    "Notes",
    [
      "Note",
      "Caption",
      "Section",
      "Current AUD",
      "Prior AUD",
      "Movement",
      "Adjustment",
      "Policy",
      "Explanation",
    ],
    [10, 31, 27, 18, 18, 18, 18, 10, 65],
  );
  const accounts = tab(
    "Accounts",
    [
      "Note",
      "Caption",
      "Account",
      "Section",
      "Before journals",
      "Adjustment",
      "Current AUD",
      "Prior AUD",
      "Movement",
      "Journal IDs",
      "Ledger closing cents before journals",
      "Ledger journal cents",
      "Adjusted ledger cents",
      "Prior ledger cents",
    ],
    [9, 30, 18, 28, 18, 18, 18, 18, 18, 43, 19, 19, 19, 19],
  );
  for (const n of d.notes) {
    notes.addRow([
      n.note,
      n.caption,
      n.section,
      n.current,
      n.prior,
      n.movement,
      n.adjustment,
      n.policy,
      n.text,
    ]);
    for (const a of n.accounts) {
      const v = a.presented;
      accounts.addRow([
        n.note,
        n.caption,
        a.account,
        n.section,
        v.original,
        v.adjustment,
        v.current,
        v.prior,
        v.movement,
        a.entries.join(", "),
        a.original,
        a.change,
        a.closing,
        a.prior,
      ]);
    }
  }
  const sources = tab(
    "Sources",
    ["Synthetic draft only", "Reference"],
    [34, 86],
  );
  sources.addRows([
    ["Entity", d.entity],
    ["Period end", d.period],
    ["Template", d.template],
    ["Prepared by", d.preparer],
    ["Engagement", d.engagement],
    ["Reporting revision", d.report],
    ["Trial balance SHA-256", d.sourceHash],
    ["Movement source", d.movementSource],
    ...d.checks.map((c) => [
      c.label + " difference",
      c.current + " current · " + c.prior + " prior",
    ]),
    [
      "Amounts",
      "Exact decimal AUD text in presentation signs. The last four account columns show signed ledger cents. Movement is current less prior.",
    ],
    [
      "Review scope",
      "Source reviews do not approve the draft wording or establish compliance.",
    ],
  ]);
  d.source.forEach((id, i) =>
    sources.addRow([["Reconciliation", "Lead schedule", "Adjustments"][i], id]),
  );
  for (const r of d.reviewers)
    sources.addRow([
      "Financial source review",
      r.source + " · " + r.by + " · " + r.at,
    ]);
  return book;
}

export async function accountsWorkbook(d: AccountsDraft) {
  return new Uint8Array(await accountsBook(d).xlsx.writeBuffer());
}

export function accountsWord(d: AccountsDraft) {
  return wordDraft((para) => {
    // Plain WordprocessingML only. All user-supplied values pass through para.
    function table(
      headers: string[],
      rows: { cells: string[]; total?: boolean }[],
      widths: number[],
    ) {
      function row(cells: string[], bold = false, header = false) {
        return (
          "<w:tr>" +
          (header ? "<w:trPr><w:tblHeader/></w:trPr>" : "") +
          cells
            .map(
              (v, i) =>
                '<w:tc><w:tcPr><w:tcW w:w="' +
                widths[i] +
                '" w:type="dxa"/>' +
                (bold ? '<w:shd w:fill="E5EFF7"/>' : "") +
                "</w:tcPr>" +
                para(v, 19, bold) +
                "</w:tc>",
            )
            .join("") +
          "</w:tr>"
        );
      }
      return (
        '<w:tbl><w:tblPr><w:tblW w:w="9200" w:type="dxa"/></w:tblPr><w:tblGrid>' +
        widths.map((w) => '<w:gridCol w:w="' + w + '"/>').join("") +
        "</w:tblGrid>" +
        row(headers, true, true) +
        rows.map((r) => row(r.cells, r.total)).join("") +
        "</w:tbl>"
      );
    }
    const lines = [
      para(d.scope, 22, true),
      para(d.entity, 34, true),
      para([d.template, d.period, d.unit, d.preparer].join(" · ")),
    ];
    for (const title of new Set(d.facts.map((f) => f.statement))) {
      lines.push(
        para(title, 27, true),
        table(
          ["Caption", "Note", "Current", "Prior"],
          d.facts
            .filter((f) => f.statement === title)
            .map((f) => ({
              cells: [f.label, String(f.note ?? ""), f.current, f.prior],
              total: f.total,
            })),
          [4300, 900, 2000, 2000],
        ),
      );
    }
    d.policies.forEach((p, i) =>
      lines.push(
        para("Policy " + (i + 1) + " · " + p.title, 24, true),
        para(p.text),
      ),
    );
    for (const n of d.notes) {
      lines.push(
        para("Note " + n.note + " · " + n.caption, 24, true),
        para(
          n.section +
            (n.policy
              ? " · Policy " + n.policy + " · " + d.policies[n.policy - 1].title
              : ""),
        ),
      );
      if (n.text) lines.push(para(n.text));
      lines.push(
        table(
          ["Account", "Before", "Journals", "Current", "Prior"],
          [
            ...n.accounts.map((a) => ({
              cells: [
                a.account,
                a.presented.original,
                a.presented.adjustment,
                a.presented.current,
                a.presented.prior,
              ],
            })),
            {
              cells: ["Total", n.original, n.adjustment, n.current, n.prior],
              total: true,
            },
          ],
          [2000, 1800, 1800, 1800, 1800],
        ),
        para("Movement · " + n.movement + " AUD"),
      );
      for (const a of n.accounts)
        if (a.entries.length)
          lines.push(
            para(
              "Account " + a.account + " · journals " + a.entries.join(", "),
              18,
            ),
          );
    }
    lines.push(
      para("Reporting source " + d.report, 18),
      para(
        "Synthetic draft · Check all disclosures and policies independently.",
        18,
      ),
    );
    return lines;
  });
}
