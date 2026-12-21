import { money } from "./core";
import type { Letter } from "./confirmations";

export function letterText(l: Letter, client: string) {
  const booked = BigInt(l.book),
    debtor = booked < 0n ? l.side === "Creditor" : l.side === "Debtor";
  const relationship =
    booked === 0n
      ? "no outstanding balance"
      : debtor
        ? "an amount due from you to " + client
        : "an amount due to you from " + client;
  return [
    "As part of the audit of " +
      client +
      ", we request independent confirmation of the balance shown below. The entity’s records show " +
      relationship +
      " as at " +
      l.asOf +
      ".",
    l.mode === "Positive"
      ? "Please reply directly to the auditor whether you agree or disagree. If you disagree, state your balance and explain each difference."
      : "Please reply directly to the auditor only if you disagree. State the balance in your records and explain each difference.",
    "Send your written response to the auditor using the return address below by " +
      l.due +
      ". Include the reference, your name, position, signature and date. Please do not return your reply through the entity.",
    "This is a request for information only. No payment is requested.",
  ];
}
export async function letterFile(l: Letter, client: string, id: string) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const blue = rgb(0.09, 0.31, 0.59),
    ink = rgb(0.12, 0.15, 0.19),
    muted = rgb(0.3, 0.35, 0.42);
  const width = 495;
  let page = pdf.addPage([595, 842]),
    y = 0;
  function header() {
    page.drawText("OPENAUDIT     /     EXTERNAL CONFIRMATION", {
      x: 50,
      y: 788,
      size: 10,
      font: bold,
      color: blue,
    });
    page.drawLine({
      start: { x: 50, y: 773 },
      end: { x: 545, y: 773 },
      color: blue,
      thickness: 1,
    });
    page.drawText("Reference   " + id, {
      x: 50,
      y: 46,
      size: 9,
      font: regular,
      color: muted,
    });
    page.drawText("Synthetic data only   /   " + pdf.getPageCount(), {
      x: 427,
      y: 46,
      size: 9,
      font: regular,
      color: muted,
    });
    y = 741;
  }
  function section(text: string, size = 11, heavy = false, color = ink) {
    const font = heavy ? bold : regular;
    function draw(s: string) {
      if (y < 76) {
        page = pdf.addPage([595, 842]);
        header();
      }
      page.drawText(s, { x: 50, y, size, font, color });
      y -= size * 1.45;
    }
    let line = "";
    for (const word of text.split(/\s+/)) {
      if (line && font.widthOfTextAtSize(line + " " + word, size) > width) {
        draw(line);
        line = "";
      }
      if (line) line += " ";
      for (const ch of word) {
        if (font.widthOfTextAtSize(line + ch, size) > width) {
          draw(line);
          line = "";
        }
        line += ch;
      }
    }
    draw(line);
    y -= 10;
  }
  const [intro, instruction, reply, footer] = letterText(l, client);
  const booked = BigInt(l.book);
  const balance =
    l.side +
    (booked < 0n ? " balance (reversed)" : " balance") +
    "     AUD " +
    money(booked < 0n ? -booked : booked);
  const sections: Parameters<typeof section>[] = [
    [l.mode + " balance confirmation", 22, true],
    ["To    " + l.party, 12, true],
    [l.address, 11, false, muted],
    [intro],
    [balance, 15, true, blue],
    [instruction, 11, true],
    [reply],
    ["Auditor return address", 10, true, blue],
    [l.replyTo, 12, true],
    [footer, 10, false, muted],
    ["Balance per your records (AUD)   ______________________________________"],
    ["Name and position   ________________________________________________"],
    ["Signature and date   ________________________________________________"],
  ];
  // Preserve legal names and addresses exactly if Helvetica lacks a glyph.
  const supported = new Set(regular.getCharacterSet());
  if (
    sections.some(([s]) =>
      [...s].some((c) => !supported.has(c.codePointAt(0)!)),
    )
  ) {
    const text = [
      "OPENAUDIT  /  SYNTHETIC DATA ONLY",
      "Reference   " + id,
      ...sections.map(([s]) => s),
    ].join("\r\n\r\n");
    return { extension: ".txt", bytes: new TextEncoder().encode(text) };
  }
  header();
  for (const args of sections) section(...args);
  pdf.setTitle(l.mode + " confirmation - " + id);
  return { extension: ".pdf", bytes: await pdf.save() };
}
