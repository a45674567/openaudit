import type { Box } from "./core.ts";

export type Fragment = { text: string; box?: Box; end: boolean };
export type Line = { text: string; box?: Box };

// Use only coordinates supported by the source. A mixed line is readable
// but cannot be used as a precise evidence selection.
export function pageLines(fragments: Fragment[]): Line[] {
  const lines: Line[] = [];
  let current: Line | undefined;
  function flush() {
    if (current) lines.push(current);
    current = undefined;
  }
  for (const { text, box, end } of fragments) {
    const value = text.trim();
    const prev = current?.box;
    if (
      prev &&
      box &&
      (prev.page !== box.page ||
        Math.abs(prev.y + prev.h - (box.y + box.h)) >
          0.35 * Math.max(prev.h, box.h) ||
        box.x > prev.x + prev.w + 0.08)
    )
      flush();
    if (value) {
      if (!current) current = { text: value, box };
      else {
        current.text += " " + value;
        if (current.box && box) {
          const a = current.box,
            x = Math.min(a.x, box.x),
            y = Math.min(a.y, box.y);
          current.box = {
            page: a.page,
            x,
            y,
            w: Math.max(a.x + a.w, box.x + box.w) - x,
            h: Math.max(a.y + a.h, box.y + box.h) - y,
          };
        } else current.box = undefined;
      }
    }
    if (end) flush();
  }
  flush();
  return lines;
}

export function percentBox(page: number, values: number[]): Box {
  const [left, top, width, height] = values;
  if (
    values.length !== 4 ||
    values.some((n) => !Number.isFinite(n) || n < 0) ||
    width <= 0 ||
    height <= 0 ||
    left + width > 100 ||
    top + height > 100
  )
    throw Error(
      "Keep the entire highlight inside the page. Width and height must be positive.",
    );
  return { page, x: left / 100, y: top / 100, w: width / 100, h: height / 100 };
}
