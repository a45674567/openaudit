import type { pdfBatch } from "./pdf";
import type { Doc } from "./core";
import { readPageIndex, writePageIndex } from "./store";

// Limit memory and vault growth. Larger documents are still searched in full.
const limit = 256 * 1024;
export function pageIndex() {
  const memory = new Map<string, string[]>();
  return async function* pages(
    doc: Doc,
    signal: AbortSignal,
    batch: ReturnType<typeof pdfBatch>,
  ) {
    const cached =
      memory.get(doc.hash) ?? (await readPageIndex(doc.id, doc.hash));
    if (cached) {
      for (const text of cached) {
        if (signal.aborted) return;
        yield text;
      }
      return;
    }
    if (signal.aborted) return;
    const pdf = await batch.open(doc.data);
    const lines: string[] = [];
    let length = 0;
    try {
      for (let n = 1; n <= pdf.numPages; n++) {
        if (signal.aborted) return;
        const page = await pdf.getPage(n);
        const text = (await page.getTextContent()).items
          .map((i) => ("str" in i ? i.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        page.cleanup();
        length += text.length + 1;
        if (length <= limit) lines.push(text);
        yield text;
      }
    } finally {
      await pdf.loadingTask.destroy();
    }
    if (length <= limit && !signal.aborted) {
      if (memory.size >= 24) memory.delete(memory.keys().next().value!);
      memory.set(doc.hash, lines);
      await writePageIndex(doc.id, doc.hash, lines);
    }
  };
}
