import Excel from "exceljs";
import Papa from "papaparse";
import JSZip from "jszip";
import { current, event, date, amount, decimal, type Event } from "./core";
import { bytes } from "./bytes";
import { render } from "./pdf";
export async function download(name: string, data: Uint8Array) {
  const raw = new Uint8Array(data);
  if ("__TAURI_INTERNALS__" in window) {
    const path = await (
      await import("@tauri-apps/plugin-dialog")
    ).save({ defaultPath: name });
    if (path)
      await (await import("@tauri-apps/plugin-fs")).writeFile(path, raw);
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([raw]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function sheet(file: File) {
  if (file.size > 10000000) throw Error("Maximum listing size 10 MB");
  if (file.name.toLowerCase().endsWith(".csv")) {
    const result = Papa.parse<string[]>(await file.text(), {
      skipEmptyLines: true,
    });
    if (result.errors.length) throw Error(result.errors[0].message);
    return result.data;
  }
  const book = new Excel.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const rows: string[][] = [];
  book.worksheets[0].eachRow({ includeEmpty: true }, (row) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, i) => {
      cells[i - 1] =
        cell.value instanceof Date
          ? cell.value.toISOString().slice(0, 10)
          : cell.formula
            ? "[formula]"
            : cell.text;
    });
    rows.push(cells);
  });
  return rows;
}
export const columns = [
  "Supplier",
  "Invoice",
  "Amount",
  "Date",
  "Description",
  "Currency",
];
export function listing(
  eng: string,
  source: string,
  rows: string[][],
  map: number[],
) {
  const rejected: string[] = [],
    events: Event[] = [];
  let total = 0n;
  rows.slice(1).forEach((row, i) => {
    const [supplier, invoice, value, day, description, code] = map.map(
      (index) => row[index]?.trim() || "",
    );
    const currency = code.toUpperCase() || "AUD";
    try {
      if (!supplier || !date(day) || !/^[A-Z]{3}$/.test(currency))
        throw Error("Check supplier, date and currency");
      const cents = amount(value);
      if (currency !== "AUD") throw Error("Only AUD listings supported");
      events.push(
        event(eng, {
          kind: "row",
          value: {
            source,
            line: i + 2,
            supplier,
            invoice,
            description,
            date: date(day),
            currency,
            cents,
          },
        }),
      );
      total += BigInt(cents);
    } catch (e) {
      rejected.push("Row " + (i + 2) + " • " + String(e));
    }
  });
  events.push(
    event(eng, {
      kind: "batch",
      source,
      count: events.length,
      total: String(total),
      rejected,
    }),
  );
  return events;
}
export { snapshot, restore } from "./archive";
export async function workbook(events: Event[]) {
  const { docs, rows, state } = current(events),
    book = new Excel.Workbook(),
    zip = new JSZip();
  function tab(name: string, labels: string[]) {
    const t = book.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    t.columns = labels.map((header) => ({
      header,
      width: Math.max(header.length + 5, 24),
    }));
    t.getRow(1).eachCell((c) => {
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF16334B" },
      };
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    });
    return t;
  }
  const overview = tab("Summary", ["Field", "Value"]),
    testing = tab("Testing", [
      "ID",
      "Supplier",
      "Invoice",
      "Date",
      "AUD",
      "Status",
      "Reason",
      "Source",
      "Line",
    ]),
    evidence = tab("Evidence", [
      "Row",
      "Document",
      "PDF",
      "Page",
      "Region",
      "Excerpt",
      "Fingerprint",
    ]),
    exceptions = tab("Exceptions", ["ID", "Supplier", "Status", "Details"]),
    reviews = tab("Review history", [
      "Target",
      "Who",
      "When",
      "Action",
      "Details",
      "Revision",
    ]),
    imports = tab("Reconciliation", ["Source", "Rows", "AUD", "Rejected"]);
  for (const e of events) {
    const p = e.payload;
    if (p.kind === "eng")
      overview.addRows([
        ["Client", p.name],
        ["Period", p.period],
        ["Procedure", "Agree transactions to invoices"],
      ]);
    if (p.kind === "plan") overview.addRows(Object.entries(p));
    if (p.kind === "batch") {
      imports.addRow([
        p.source,
        p.count,
        decimal(BigInt(p.total)),
        p.rejected.length,
      ]);
      p.rejected.forEach((s) => imports.addRow([p.source, "", "", s]));
    }
    if (["decision", "review", "note"].includes(p.kind))
      reviews.addRow([e.target, e.by, e.at, p.kind, JSON.stringify(p), e.id]);
  }
  for (const d of docs) zip.file("evidence/" + d.id + ".pdf", bytes(d.data));
  for (const r of rows) {
    const { status, decision } = state(r.id);
    const line = testing.addRow([
      r.id,
      r.supplier,
      r.invoice,
      r.date,
      Math.abs(r.cents) < 1e15 ? r.cents / 100 : decimal(r.cents),
      status,
      decision?.reason,
      r.source,
      r.line,
    ]);
    line.getCell(5).numFmt = "#,##0.00";
    if (decision?.status !== "Matched")
      exceptions.addRow([r.id, r.supplier, status, decision?.reason]);
    for (const l of decision?.links || []) {
      const d = docs.find((x) => x.id === l.doc)!,
        b = l.region;
      let link;
      if (b) {
        const { canvas } = await render(d.data, b.page);
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#ffcc0055";
        ctx.fillRect(
          b.x * canvas.width,
          b.y * canvas.height,
          b.w * canvas.width,
          b.h * canvas.height,
        );
        const path = "evidence/" + r.id + "-" + d.id + ".png";
        zip.file(path, canvas.toDataURL().split(",")[1], { base64: true });
        link = { text: "View highlight", hyperlink: path };
      }
      evidence.addRow([
        r.id,
        d.name,
        { text: "Open PDF", hyperlink: "evidence/" + d.id + ".pdf" },
        b?.page,
        JSON.stringify(b),
        link,
        d.hash,
      ]);
    }
  }
  zip.file("Working paper.xlsx", await book.xlsx.writeBuffer());
  return zip.generateAsync({ type: "uint8array" });
}
