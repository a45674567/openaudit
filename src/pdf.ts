import { vision } from "./acceleration";
import { hash, bytes, encode } from "./bytes";
import { getDocument, GlobalWorkerOptions, PDFWorker } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { analysePages, type Layout } from "./extraction";
import { money, type Box } from "./core";
GlobalWorkerOptions.workerSrc = worker;
export const pdfTask = (data: string, parser?: PDFWorker) =>
  getDocument({
    data: bytes(data),
    worker: parser,
    standardFontDataUrl: location.origin + "/fonts/",
    wasmUrl: location.origin + "/wasm/",
  });
export const openPdf = (data: string) => pdfTask(data).promise;
export async function render(data: string, page: number, width = 1200) {
  const pdf = await openPdf(data);
  try {
    return await paint(pdf, page, width);
  } finally {
    await pdf.loadingTask.destroy();
  }
}
export async function paint(
  pdf: Awaited<ReturnType<typeof openPdf>>,
  page: number,
  width = 1200,
  signal?: AbortSignal,
) {
  const p = await pdf.getPage(page);
  signal?.throwIfAborted?.();
  const vp = p.getViewport({
      scale: width / p.getViewport({ scale: 1 }).width,
    }),
    canvas = document.createElement("canvas");
  if (vp.height > 8000) throw Error("Page too tall");
  canvas.width = vp.width;
  canvas.height = vp.height;
  const task = p.render({ canvas, viewport: vp });
  const stop = () => task.cancel();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    if (signal?.aborted) stop();
    await task.promise;
    return { canvas, count: pdf.numPages };
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}

// PDF.js destroys a worker created by getDocument when that file closes.
// Explicit ownership lets one sequential batch reuse the parser across files.
export function pdfBatch() {
  let parser: PDFWorker | undefined;
  return {
    open(data: string) {
      return pdfTask(data, (parser ??= new PDFWorker())).promise;
    },
    close() {
      parser?.destroy();
      parser = undefined;
    },
  };
}
// A batch owns a single OCR engine. Never retain it across engagements.
export function ocrBatch() {
  const parser = pdfBatch();
  let worker: import("tesseract.js").Worker | undefined;
  return {
    open: parser.open,
    async read(canvas: HTMLCanvasElement) {
      const native = await vision(canvas);
      if (native) return { ...native, engine: "Apple Vision" };
      if (!worker) {
        const { createWorker } = await import("tesseract.js");
        worker = await createWorker("eng", 1, {
          workerPath: location.origin + "/worker.min.js",
          corePath: location.origin + "/tesseract-core-lstm.wasm.js",
          langPath: location.origin,
        });
      }
      const { text, confidence } = (await worker.recognize(canvas)).data;
      return { text, confidence, engine: "Tesseract" };
    },
    async close() {
      parser.close();
      await worker?.terminate();
      worker = undefined;
    },
  };
}
export async function extract(file: File) {
  return (await inspectPdf(file)).value;
}
export async function inspectPdf(
  file: File,
  layout?: Layout,
  batch?: ReturnType<typeof ocrBatch>,
) {
  const ocr = batch ?? ocrBatch(),
    engines = new Set<string>();
  if (file.size > 20_000_000) throw Error("Maximum PDF size is 20 MB");
  const raw = new Uint8Array(await file.arrayBuffer()),
    data = encode(raw),
    pdf = await (batch ? batch.open(data) : openPdf(data));
  const pages: { text: string; skipped: boolean }[] = [];
  const count = pdf.numPages;
  let engine = "PDF.js";
  const confidence: number[] = [];
  const spans: { s: string; b: Box }[] = [];
  try {
    for (let page = 1; page <= Math.min(count, 50); page++) {
      const p = await pdf.getPage(page),
        v = p.getViewport({ scale: 1 }),
        items = (await p.getTextContent()).items;
      let line = "";
      const rows: { y: number; x: number; s: string }[] = [];

      for (const i of items)
        if ("str" in i && i.str.trim()) {
          const [x, y] = v.convertToViewportPoint(
            i.transform[4],
            i.transform[5],
          );
          if (
            !v.rotation &&
            x >= 0 &&
            y >= i.height &&
            x + i.width <= v.width &&
            y <= v.height &&
            i.width * i.height > 0
          )
            spans.push({
              s: i.str,
              b: {
                page,
                x: x / v.width,
                y: (y - i.height) / v.height,
                w: i.width / v.width,
                h: i.height / v.height,
              },
            });
          rows.push({ x, y, s: i.str.trim() });
        }
      const grouped: (typeof rows)[] = [];
      for (const cell of rows.sort((a, b) => a.y - b.y)) {
        const last = grouped.at(-1);
        if (last && Math.abs(last[0].y - cell.y) < 2.5) last.push(cell);
        else grouped.push([cell]);
      }
      line = grouped
        .map((r) =>
          r
            .sort((a, b) => a.x - b.x)
            .map((c) => c.s)
            .join(" "),
        )
        .join("\n");
      if (!line.trim() && confidence.length < 5) {
        const result = await ocr.read((await paint(pdf, page, 1600)).canvas);
        line = result.text;
        engines.add(result.engine);
        confidence.push(result.confidence);
        engine =
          [...engines].join(" / ") +
          " · lowest page confidence " +
          Math.min(...confidence) +
          "%";
      }
      pages.push({ text: line, skipped: !line.trim() });
    }
  } finally {
    try {
      await pdf.loadingTask.destroy();
    } finally {
      if (!batch) await ocr.close();
    }
  }
  const { info, fields } = analysePages(pages, count, spans, layout);
  return {
    info,
    value: {
      data,
      hash: await hash(raw),
      name: file.name,
      engine: engine + " · " + info.kind,
      ...fields,
    },
  };
}
export async function demoPDF(
  supplier: string,
  invoice: string,
  cents: number,
  date: string,
  desc: string,
) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create(),
    p = pdf.addPage([520, 575]),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold),
    reg = await pdf.embedFont(StandardFonts.Helvetica);
  const blue = rgb(0.16, 0.29, 0.82),
    ink = rgb(0.09, 0.14, 0.23),
    grey = rgb(0.34, 0.39, 0.48);
  function t(
    s: string,
    x: number,
    y: number,
    size = 11,
    b = false,
    color = ink,
  ) {
    p.drawText(s, { x, y: 575 - y, size, font: b ? bold : reg, color });
  }
  const rule = (y: number) =>
    p.drawLine({
      start: { x: 32, y: 575 - y },
      end: { x: 488, y: 575 - y },
      color: rgb(0.83, 0.85, 0.9),
    });
  for (let i = 0; i < 3; i++)
    p.drawRectangle({
      x: 32 + i * 10,
      y: 512,
      width: 7,
      height: [16, 29, 22][i],
      color: blue,
    });
  t(supplier, 69, 56, 18, true, blue);
  t("TAX INVOICE", 373, 55, 17, true);
  t("ABN  00 000 000 000", 33, 87, 10, false, grey);
  t("18 York Street, Sydney NSW 2000", 33, 104, 10, false, grey);
  rule(125);
  t("BILL TO", 33, 153, 10, true, grey);
  t("Harbour & Co Pty Ltd", 33, 176, 13, true);
  t("42 Pitt Street", 33, 196);
  t("Sydney NSW 2000", 33, 212);
  t("Invoice no.", 305, 153, 11, false, grey);
  t(invoice, 405, 153, 11, true);
  t("Date", 305, 177, 11, false, grey);
  t(date, 405, 177);
  t("Currency", 305, 201, 11, false, grey);
  t("AUD", 405, 201);
  p.drawRectangle({
    x: 32,
    y: 304,
    width: 456,
    height: 32,
    color: rgb(0.94, 0.95, 0.99),
  });
  t("Description", 43, 259, 11, true);
  t("Qty", 322, 259, 11, true);
  t("Amount", 414, 259, 11, true);
  const gst = Math.round(cents / 11);
  t(desc, 43, 299);
  t("1", 327, 299);
  t(money(cents - gst), 413, 299);
  rule(316);
  t("Subtotal", 306, 344);
  t(money(cents - gst), 413, 344);
  t("GST", 306, 368);
  t(money(gst), 413, 368);
  rule(386);
  t("Total AUD", 306, 414, 13, true);
  t(money(cents), 411, 414, 13, true);
  rule(485);
  t("Payment terms: 30 days", 33, 509, 10, false, grey);
  t("Thank you for your business.", 33, 531, 10, false, grey);
  return new File([new Uint8Array(await pdf.save())], invoice + ".pdf");
}

import { pageLines, type Fragment } from "./page-text";
export async function accessiblePage(data: string, page: number) {
  const pdf = await openPdf(data);
  try {
    const source = await pdf.getPage(page);
    const vp = source.getViewport({ scale: 1 });
    const items = (await source.getTextContent()).items;
    const fragments: Fragment[] = [];
    for (const t of items) {
      if (!("str" in t)) continue;
      const [x, y] = vp.convertToViewportPoint(t.transform[4], t.transform[5]);
      const located =
        !vp.rotation &&
        !t.transform[1] &&
        !t.transform[2] &&
        t.transform[0] > 0 &&
        t.transform[3] > 0 &&
        t.width > 0 &&
        t.height > 0 &&
        x >= 0 &&
        y >= t.height &&
        x + t.width <= vp.width &&
        y <= vp.height;
      fragments.push({
        text: t.str,
        end: t.hasEOL,
        box: located
          ? {
              page,
              x: x / vp.width,
              y: (y - t.height) / vp.height,
              w: t.width / vp.width,
              h: t.height / vp.height,
            }
          : undefined,
      });
    }
    return pageLines(fragments);
  } finally {
    await pdf.loadingTask.destroy();
  }
}
