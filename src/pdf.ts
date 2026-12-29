import { hash, bytes, encode } from "./bytes";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { amount, date, money, type Box } from "./core";
GlobalWorkerOptions.workerSrc = worker;
export const openPdf = (data: string) =>
  getDocument({
    data: bytes(data),
    standardFontDataUrl: location.origin + "/fonts/",
    wasmUrl: location.origin + "/wasm/",
  }).promise;
export async function render(data: string, page: number, width = 1200) {
  const pdf = await openPdf(data);
  try {
    const p = await pdf.getPage(page),
      vp = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width }),
      canvas = document.createElement("canvas");
    if (vp.height > 8000) throw Error("Page too tall");
    canvas.width = vp.width;
    canvas.height = vp.height;
    await p.render({ canvas, viewport: vp }).promise;
    return { canvas, count: pdf.numPages };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
export async function extract(file: File) {
  if (file.size > 20_000_000) throw Error("Maximum PDF size is 20 MB");
  const raw = new Uint8Array(await file.arrayBuffer()),
    data = encode(raw),
    pdf = await openPdf(data);
  let text = "",
    engine = "PDF.js",
    region: Box | undefined;
  const confidence: number[] = [];
  const spans: { s: string; b: Box }[] = [];
  try {
    for (let page = 1; page <= Math.min(pdf.numPages, 10); page++) {
      const p = await pdf.getPage(page),
        v = p.getViewport({ scale: 1 }),
        items = (await p.getTextContent()).items;
      let line = "";
      for (const i of items)
        if ("str" in i && i.str.trim()) {
          line += i.str.trim() + " ";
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
          if (i.hasEOL) line += "\n";
        }
      if (!line.trim() && page <= 3) {
        const { createWorker } = await import("tesseract.js");
        const w = await createWorker("eng", 1, {
          workerPath: location.origin + "/worker.min.js",
          corePath: location.origin + "/tesseract-core-lstm.wasm.js",
          langPath: location.origin,
        });
        try {
          const result = (
            await w.recognize((await render(data, page, 1600)).canvas)
          ).data;
          line = result.text;
          confidence.push(result.confidence);
          engine =
            "Tesseract · lowest page confidence " +
            Math.min(...confidence) +
            "%";
        } finally {
          await w.terminate();
        }
      }
      text += line + "\n";
    }
  } finally {
    await pdf.loadingTask.destroy();
  }
  engine +=
    " · " +
    (/\bcredit (?:note|memo)\b/i.test(text)
      ? "Possible credit note"
      : /\binvoice\b/i.test(text)
        ? "Possible invoice"
        : "Unclassified");
  const field = (re: RegExp) => text.match(re)?.[1]?.trim() || "";
  const total = field(
    /(?:\btotal(?:\s+(?:aud|due|incl\.? gst))?|amount due)\s*[:$ ]*([-\d,]+\.\d\d)/i,
  );
  const cents = total ? amount(total) : 0;
  if (total) region = spans.findLast((i) => i.s.includes(total))?.b;
  return {
    data,
    hash: await hash(raw),
    name: file.name,
    engine,
    region,
    cents,
    currency: total
      ? field(/\b(USD|EUR|GBP|NZD|CAD|AUD)\b/i).toUpperCase() || "AUD"
      : "",
    supplier:
      field(/(?:supplier|from)\s*:\s*([^\n]+)/i) ||
      text
        .trim()
        .split(/tax invoice|ABN|\n/i)[0]
        .trim()
        .slice(0, 100),
    invoice: field(/invoice\s*(?:no\.?|number|#|:)\s*:?\s*([\w-]+)/i),
    date: date(field(/date\s*:?\s*([\d./-]+)/i)),
    abn: field(/ABN\s*:?\s*([\d ]{11,14})/i),
    gst: field(/GST\s*[:$ ]*([\d,]+\.\d\d)/i),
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
