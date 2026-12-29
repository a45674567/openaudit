import { z } from "zod";
import { amount, date, type Event, type Box } from "./core.ts";

export const extractionKey = "org.openaudit.extraction";
export const labels = ["Supplier", "Invoice", "Date", "Total"] as const;
const label = z
  .string()
  .trim()
  .max(64)
  .refine((v) => !/[\r\n]/.test(v));
const templateSchema = z.strictObject({
  name: label.min(1),
  Supplier: label,
  Invoice: label,
  Date: label,
  Total: label,
});
export type Layout = z.infer<typeof templateSchema>;
export const emptyLayout: Layout = {
  name: "",
  Supplier: "",
  Invoice: "",
  Date: "",
  Total: "",
};
const page = z.number().int().min(1).max(50);
const record = z.object({
  kind: z.enum([
    "Invoice",
    "Credit note",
    "Bank statement",
    "Purchase order",
    "Receipt",
    "Unclassified",
  ]),
  pages: z.number().int().positive(),
  inspected: page,
  skipped: z.array(page).max(50),
  totalPage: page.optional(),
  layout: templateSchema.optional(),
  truncated: z.boolean(),
  warnings: z.array(z.string().max(140)).max(10),
  lines: z
    .array(
      z.object({
        page,
        line: z.number().int().positive(),
        description: z.string().max(250),
        quantity: z.string().max(25),
        unit: z.string().max(35),
        cents: z.number().int().safe(),
      }),
    )
    .max(300),
});
export type Extraction = z.infer<typeof record>;
export function details(e?: Event) {
  const result = record.safeParse(e?.extensions?.[extractionKey]);
  return result.success ? result.data : undefined;
}
export function layouts(events: Event[]) {
  const found = new Map<string, Layout>();
  for (const e of events)
    if (e.payload.kind === "doc") {
      const l = details(e)?.layout;
      if (l) found.set(l.name, l);
    }
  return [...found.values()];
}
type Page = { text: string; skipped?: boolean };
type Span = { s: string; b: Box };
const cash = String.raw`(?:\(\s*)?[+-]?\s*\$?\s*\d[\d,]*\.\d{2}\)?`;
function parseMoney(s: string) {
  const v = s.replace(/\s|\$/g, "").replace(/^\+/, "");
  try {
    return amount(v);
  } catch {
    return undefined;
  }
}
function strip(line: string, key: string) {
  if (!key || !line.toLowerCase().startsWith(key.toLowerCase())) return;
  const rest = line.slice(key.length);
  if (/[a-z0-9]$/i.test(key) && /^[a-z0-9]/i.test(rest)) return;
  return rest.replace(/^\s*[:#]?\s*/, "").trim();
}
const item = new RegExp(
  String.raw`^(.+?)\s+(\d+(?:\.\d+)?)(?:\s+(${cash}))?\s+(${cash})$`,
  "i",
);
const lastAmount = new RegExp(
  String.raw`^(?:(?:AUD|USD|NZD|GBP|EUR|CAD)\s*)?(${cash})(?:\s*(?:AUD|USD|NZD|GBP|EUR|CAD))?$`,
  "i",
);
export function analysePages(
  pages: Page[],
  count: number,
  spans: Span[] = [],
  requested?: Layout,
) {
  const layout = requested?.name.trim()
    ? templateSchema.parse(requested)
    : undefined;
  if (requested && !layout && labels.some((k) => requested[k].trim()))
    throw Error("Name this layout before importing.");
  const text = pages.map((p) => p.text).join("\n");
  const kind = /\bcredit (?:note|memo)\b/i.test(text)
    ? "Credit note"
    : /\bbank statement\b/i.test(text)
      ? "Bank statement"
      : /\b(?:tax )?invoice\b/i.test(text)
        ? "Invoice"
        : /\bpurchase order\b/i.test(text)
          ? "Purchase order"
          : /\breceipt\b/i.test(text)
            ? "Receipt"
            : "Unclassified";
  const info: Extraction = {
    kind,
    pages: count,
    inspected: pages.length,
    skipped: [],
    lines: [],
    warnings: [],
    truncated: count > pages.length,
    ...(layout ? { layout } : {}),
  };
  const totals: { page: number; rank: number; cents: number; raw: string }[] =
    [];
  const custom: Partial<Record<(typeof labels)[number], string>> = {};
  const field = (re: RegExp) => text.match(re)?.[1]?.trim() || "";
  const defaultCurrency = field(/\b(USD|EUR|GBP|NZD|CAD|AUD)\b/i).toUpperCase();
  for (const [i, p] of pages.entries()) {
    if (p.skipped) info.skipped.push(i + 1);
    let header = false;
    for (const [j, s] of p.text.split(/\r?\n/).entries()) {
      const line = s.trim().replace(/[ \t]+/g, " ");
      if (!line || line.length > 600) continue;
      if (layout)
        for (const k of labels) {
          const val = strip(line, layout[k]);
          if (val && !custom[k]) custom[k] = val;
        }
      const labelMatch = line.match(
        /^(grand total|invoice total|total incl\.? gst|amount due|total due|balance due|total)\b\s*:?\s*/i,
      );
      const value = layout?.Total
        ? strip(line, layout.Total)
        : labelMatch
          ? line.slice(labelMatch[0].length)
          : undefined;
      if (value) {
        const raw = value.match(lastAmount)?.[1]?.trim();
        const money = raw ? parseMoney(raw) : undefined;
        if (money !== undefined)
          totals.push({
            page: i + 1,
            rank: layout?.Total
              ? 4
              : /^(grand|invoice|total incl)/i.test(line)
                ? 3
                : /due/i.test(labelMatch?.[1] || "")
                  ? 1
                  : 2,
            cents: money,
            raw: raw!,
          });
      }
      if (
        /\b(qty|quantity|units)\b/i.test(line) &&
        /\b(total|value|amount|price|net)\b/i.test(line)
      ) {
        header = true;
        continue;
      }
      if (
        /^(?:sub\s*total|total|grand total|GST|amount due|balance due|tax)\b/i.test(
          line,
        )
      ) {
        header = false;
        continue;
      }
      if (!header) continue;
      const m = line.match(item);
      if (!m) continue;
      const cents = parseMoney(m[4]);
      if (cents === undefined) continue;
      if (info.lines.length >= 300) {
        info.truncated = true;
        continue;
      }
      info.lines.push({
        page: i + 1,
        line: j + 1,
        description: m[1].slice(0, 250),
        quantity: m[2].slice(0, 25),
        unit: m[3]?.trim().slice(0, 35) ?? "",
        cents,
      });
    }
  }
  const selected = totals.sort((a, b) => b.rank - a.rank || b.page - a.page)[0];
  if (selected) info.totalPage = selected.page;
  if (info.truncated || info.skipped.length)
    info.warnings.push("Incomplete extraction. Inspect all pages and amounts.");
  if (!selected) info.warnings.push("No recognised total.");
  if (new Set(totals.map((t) => t.cents)).size > 1)
    info.warnings.push("Different totals or balances appear in this document.");
  if (!defaultCurrency && selected)
    info.warnings.push("Currency missing. AUD assumed.");
  const mixed =
    new Set(text.toUpperCase().match(/\b(?:USD|EUR|GBP|NZD|CAD|AUD)\b/g)).size >
    1;
  if (mixed) info.warnings.push("Multiple currencies. Check the original.");
  if (layout)
    for (const k of labels)
      if (layout[k] && !custom[k])
        info.warnings.push("Layout label missing for " + k + ".");
  const raw = selected?.raw.replace(/[^\d,.]/g, "");
  const region = raw
    ? spans.findLast((v) => v.b.page === selected.page && v.s.includes(raw))?.b
    : undefined;
  const cents = selected?.cents ?? 0;
  if (kind === "Credit note" && cents > 0)
    info.warnings.push(
      "Positive credit total treated as a negative amount. Check the sign.",
    );
  return {
    info: record.parse(info),
    fields: {
      cents: kind === "Credit note" ? -Math.abs(cents) : cents,
      currency: selected && !mixed ? defaultCurrency || "AUD" : "",
      invoice: layout?.Invoice
        ? custom.Invoice || ""
        : field(/invoice\s*(?:no\.?|number|#|:)\s*:?\s*([\w-]+)/i) ||
          field(/credit (?:note|memo)\s*(?:no\.?|number|#|:)\s*:?\s*([\w-]+)/i),
      date: date(
        layout?.Date ? custom.Date || "" : field(/date\s*:?\s*([\d./-]+)/i),
      ),
      supplier: layout?.Supplier
        ? custom.Supplier || ""
        : field(/(?:supplier|from)\s*:\s*([^\n]+)/i) ||
          text
            .trim()
            .split(/tax invoice|ABN|\n/i)[0]
            .trim()
            .slice(0, 100),
      abn: field(/ABN\s*:?\s*([\d ]{11,14})/i),
      gst: field(/GST\s*[:$ ]*([\d,]+\.\d\d)/i),
      region,
    },
  };
}
