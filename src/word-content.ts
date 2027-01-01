import { SaxesParser } from "saxes";
import type { AccountsDraft } from "./accounts-pack.ts";
type Block = string | string[][];

export function expectedWord(d: AccountsDraft) {
  const blocks: { label: string; value: Block }[] = [];
  function match(label: string, value: Block) {
    blocks.push({ label, value });
  }
  match("scope", d.scope);
  match("entity", d.entity);
  match("cover", [d.template, d.period, d.unit, d.preparer].join(" · "));
  for (const name of new Set(d.facts.map((f) => f.statement))) {
    match(name, name);
    match(name, [
      ["Caption", "Note", "Current", "Prior"],
      ...d.facts
        .filter((f) => f.statement === name)
        .map((f) => [f.label, String(f.note ?? ""), f.current, f.prior]),
    ]);
  }
  d.policies.forEach((p, i) => {
    const label = "Policy " + (i + 1);
    match(label, label + " · " + p.title);
    match(label, p.text);
  });
  for (const n of d.notes) {
    const title = "Note " + n.note;
    const label = title + " · " + n.caption;
    match(label, label);
    match(
      label,
      n.policy === null
        ? n.section
        : [
            n.section,
            "Policy " + n.policy,
            d.policies[n.policy - 1].title,
          ].join(" · "),
    );
    if (n.text) match(label, n.text);
    match(label, [
      ["Account", "Before", "Journals", "Current", "Prior"],
      ...n.accounts.map(({ account, presented: p }) => [
        account,
        p.original,
        p.adjustment,
        p.current,
        p.prior,
      ]),
      ["Total", n.original, n.adjustment, n.current, n.prior],
    ]);
    match(label, "Movement · " + n.movement + " AUD");
    for (const a of n.accounts)
      if (a.entries.length)
        match(
          label,
          "Account " + a.account + " · journals " + a.entries.join(", "),
        );
  }
  match("report", "Reporting source " + d.report);
  match(
    "scope",
    "Synthetic draft · Check all disclosures and policies independently.",
  );

  return blocks;
}

// Preserve empty cells and run boundaries without conflating a line break
// with a new paragraph. Never attempt to align an altered table layout.
export function parseWord(xml: string): Block[] {
  const blocks: Block[] = [];
  const parser = new SaxesParser({ xmlns: true });
  const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  let table: string[][] | undefined,
    row: string[] | undefined,
    paragraph = "",
    hasParagraph = false,
    nodes = 0,
    body = false;
  const stack: string[] = [];
  function unexpected(): never {
    throw Error(
      "Unsupported Word content. Keep one paragraph per cell and the original tables. Remove fields, tracked changes, comments, hidden text and objects.",
    );
  }
  const ignored = new Set([
    "pPr",
    "rPr",
    "tblPr",
    "tblGrid",
    "trPr",
    "tcPr",
    "sectPr",
  ]);
  const passive = new Set([
    "bookmarkStart",
    "bookmarkEnd",
    "proofErr",
    "lastRenderedPageBreak",
  ]);
  let propertyDepth = 0;
  parser.on("doctype", unexpected);
  parser.on("cdata", unexpected);
  parser.on("opentag", (tag) => {
    if (++nodes > 600000 || stack.length >= 48 || tag.uri !== word)
      unexpected();
    const parent = stack.at(-1),
      k = tag.local;
    stack.push(k);
    if (
      /^(?:vanish|webHidden|specVanish|del|ins|moveFrom|moveTo|vMerge|hMerge|gridSpan|hidden|.*Change|fldChar|instrText|altChunk|object|drawing|hyperlink|subDoc|contentPart)$/.test(
        k,
      )
    )
      unexpected();
    if (propertyDepth) {
      if (["t", "p", "r", "tbl", "tc", "tr", "br", "tab"].includes(k))
        unexpected();
      return;
    }
    if (ignored.has(k)) {
      propertyDepth = stack.length;
      return;
    }
    if (passive.has(k)) return;
    switch (k) {
      case "document":
        if (parent) unexpected();
        break;
      case "body":
        if (parent !== "document" || body) unexpected();
        body = true;
        break;
      case "tbl":
        if (parent !== "body" || table) unexpected();
        table = [];
        break;
      case "tr":
        if (parent !== "tbl" || !table || row) unexpected();
        row = [];
        break;
      case "tc":
        if (parent !== "tr" || !row) unexpected();
        hasParagraph = false;
        break;
      case "p":
        if (parent !== "body" && (parent !== "tc" || hasParagraph))
          unexpected();
        paragraph = "";
        hasParagraph = true;
        break;
      case "r":
        if (parent !== "p") unexpected();
        break;
      case "t":
        if (parent !== "r") unexpected();
        break;
      case "br":
      case "cr":
      case "tab":
        if (parent !== "r") unexpected();
        paragraph += k === "tab" ? "\t" : "\n";
        break;
      default:
        unexpected();
    }
  });
  parser.on("text", (text) => {
    if (stack.at(-1) === "t") {
      paragraph += text;
      if (paragraph.length > 10000) unexpected();
    } else if (text.trim()) unexpected();
  });
  parser.on("closetag", (tag) => {
    if (propertyDepth) {
      if (propertyDepth === stack.length) propertyDepth = 0;
      stack.pop();
      return;
    }
    stack.pop();
    switch (tag.local) {
      case "p":
        if (row) row.push(paragraph);
        else blocks.push(paragraph);
        break;
      case "tc":
        if (!hasParagraph) unexpected();
        break;
      case "tr":
        if (!row || !table) unexpected();
        table.push(row);
        row = undefined;
        break;
      case "tbl":
        if (!table) unexpected();
        blocks.push(table);
        table = undefined;
        break;
    }
  });
  try {
    parser.write(xml).close();
  } catch {
    unexpected();
  }
  if (!body) unexpected();
  return blocks;
}
