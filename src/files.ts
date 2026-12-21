import Excel from "exceljs";
import Papa from "papaparse";
import JSZip from "jszip";
import {
  current,
  event,
  eventSchema,
  date,
  amount,
  decimal,
  type Event,
} from "./core";
import { bytes, hash, render } from "./pdf";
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
export async function snapshot(events: Event[]) {
  const zip = new JSZip(),
    paths: Record<string, string> = {};
  async function add(path: string, raw: Uint8Array<ArrayBuffer>) {
    paths[path] = await hash(raw);
    zip.file(path, raw);
  }
  const lines = [];
  for (const e of events) {
    if (e.payload.kind === "doc") {
      const v = e.payload.value;
      await add("evidence/originals/" + e.target + ".pdf", bytes(v.data));
      lines.push(
        JSON.stringify({
          ...e,
          payload: { kind: "doc", value: { ...v, data: "" } },
        }),
      );
    } else lines.push(JSON.stringify(e));
  }
  await add("audit-trail.jsonl", new TextEncoder().encode(lines.join("\n")));
  zip.file(
    "manifest.json",
    JSON.stringify(
      { version: "0.1", engagement: events[0].eng, files: paths },
      null,
      2,
    ),
  );
  return zip.generateAsync({ type: "uint8array" });
}
export async function restore(file: File) {
  if (file.size > 200000000) throw Error("Package over 200 MB");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  let size = 0;
  for (const f of Object.values(zip.files)) {
    if (f.dir) continue;
    const meta = (f as any)._data;
    if (
      meta.compressedSize !== meta.uncompressedSize ||
      (size += meta.uncompressedSize) > 200000000 ||
      f.unsafeOriginalName !== f.name ||
      !/^(manifest\.json|audit-trail\.jsonl|evidence\/originals\/[a-f0-9-]+\.pdf)$/.test(
        f.name,
      )
    )
      throw Error("Invalid archive entry");
  }
  const m = JSON.parse(await zip.file("manifest.json")!.async("text"));
  if (m.version !== "0.1") throw Error("Unsupported format");
  const get = async (path: string) => {
    const raw = new Uint8Array(await zip.file(path)!.async("uint8array"));
    if ((await hash(raw)) !== m.files[path])
      throw Error("Fingerprint mismatch");
    return raw;
  };
  const events = new TextDecoder()
    .decode(await get("audit-trail.jsonl"))
    .split("\n")
    .map((s) => eventSchema.parse(JSON.parse(s)));
  const targets = new Map(events.map((e) => [e.id, e.target])),
    docs = new Set(
      events.filter((e) => e.payload.kind === "doc").map((e) => e.target),
    ),
    rows = new Set(
      events.filter((e) => e.payload.kind === "row").map((e) => e.target),
    );
  if (
    events.filter((e) => e.payload.kind === "eng" && e.target === m.engagement)
      .length !== 1 ||
    targets.size !== events.length
  )
    throw Error("Invalid engagement");
  for (const e of events) {
    const p = e.payload;
    if (
      e.eng !== m.engagement ||
      e.parents.some((id) => targets.get(id) !== e.target) ||
      (p.kind === "decision" &&
        (!rows.has(e.target) || p.value.links.some((l) => !docs.has(l.doc)))) ||
      (p.kind === "review" && targets.get(p.revision) !== e.target)
    )
      throw Error("Broken reference");
    if (p.kind === "doc") {
      const path = "evidence/originals/" + e.target + ".pdf";
      const raw = await get(path);
      if (m.files[path] !== p.value.hash) throw Error("PDF mismatch");
      p.value.data = (await import("./pdf")).encode(raw);
    }
  }
  return events;
}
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
