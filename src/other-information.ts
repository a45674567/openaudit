import { z } from "zod";
import type { Event } from "./core.ts";
import type { Report, statements } from "./reporting.ts";
import { toCents } from "./balance.ts";

export const outcomes = [
  "Pending",
  "Consistent",
  "Difference explained",
  "Corrected other information",
  "Uncorrected other information",
  "Financial report affected",
  "Understanding revised",
] as const;
const note = z.string().trim().max(4000),
  name = z.string().trim().max(300),
  date = z.iso.date().nullable();
const comparison = z.object({
  id: z.uuid(),
  page: z.number().int().min(1).max(100000).nullable(),
  item: name,
  line: z.string().max(500),
  period: z.enum(["current", "prior"]),
  amount: z
    .string()
    .trim()
    .max(64)
    .refine((v) => {
      if (!v) return true;
      try {
        toCents(v);
        return true;
      } catch {
        return false;
      }
    }, "Use signed AUD amounts with up to two decimal places."),
  explanation: note,
});
const document = z.object({
  id: z.uuid(),
  title: name,
  received: date,
  doc: z.uuid().nullable(),
  reference: note,
  owner: name,
  due: date,
  request: note,
  work: note,
  checks: z.array(comparison).max(100),
  knowledge: note,
  concerns: note,
  outcome: z.enum(outcomes),
  investigation: note,
  correction: note,
  escalation: note,
  response: note,
  description: note,
});
export const otherInformationSchema = z.object({
  listed: z.boolean(),
  arrangements: note,
  documents: z.array(document).max(50),
  modification: note,
  limitation: note,
  mandated: z.boolean(),
  legalBasis: note,
  conclusion: note,
});
export type Information = z.infer<typeof otherInformationSchema>;
export type AnnualDocument = z.infer<typeof document>;
export type Comparison = z.infer<typeof comparison>;
export type StatementLine = ReturnType<typeof statements>["lines"][number];
export function newInformation(listed = false): Information {
  return {
    listed,
    arrangements: "",
    documents: [],
    modification: "",
    limitation: "",
    mandated: false,
    legalBasis: "",
    conclusion: "",
  };
}
export function newAnnualDocument(id: string): AnnualDocument {
  return {
    id,
    title: "",
    received: null,
    doc: null,
    reference: "",
    owner: "",
    due: null,
    request: "",
    work: "",
    checks: [],
    knowledge: "",
    concerns: "",
    outcome: "Pending",
    investigation: "",
    correction: "",
    escalation: "",
    response: "",
    description: "",
  };
}
export function newComparison(id: string): Comparison {
  return {
    id,
    page: null,
    item: "",
    line: "",
    period: "current",
    amount: "",
    explanation: "",
  };
}
// Labels can recur across statements and a caption can share a total's name.
export const lineKey = (l: StatementLine) =>
  JSON.stringify([l.statement, l.label, l.total]);
export function lineIndex(lines: StatementLine[]) {
  const index = new Map<string, StatementLine>();
  for (const line of lines) index.set(lineKey(line), line);
  return index;
}
export function compareItem(c: Comparison, index: Map<string, StatementLine>) {
  const line = index.get(c.line);
  const expected = line?.[c.period];
  let actual: bigint | undefined;
  if (c.amount.trim()) {
    try {
      actual = BigInt(toCents(c.amount));
    } catch {
      return {
        expected,
        error: "Enter a signed AUD amount with up to two decimal places.",
      };
    }
  }
  return {
    expected,
    actual,
    difference:
      expected !== undefined && actual !== undefined
        ? actual - expected
        : undefined,
  };
}
export function informationRefs(p: Report) {
  return [
    ...new Set(
      p.otherInformation?.documents.flatMap((d) => (d.doc ? [d.doc] : [])) ??
        [],
    ),
  ];
}
export function validateCopies(
  p: Report,
  eng: string,
  byId: Map<string, Event>,
) {
  for (const d of p.otherInformation?.documents ?? []) {
    if (!d.doc) continue;
    const e = byId.get(d.doc);
    if (
      e?.eng !== eng ||
      e.payload.kind !== "doc" ||
      !e.payload.value.annualPages
    )
      throw Error("Invalid annual report PDF reference.");
    const count = e.payload.value.annualPages;
    if (d.checks.some((c) => c.page && c.page > count))
      throw Error("A comparison page exceeds the retained PDF.");
  }
}
export function needsSection(p: Report) {
  const a = p.otherInformation;
  return (
    !!a &&
    (a.mandated ||
      (p.opinion !== "Disclaimer" &&
        (a.listed || a.documents.some((d) => d.received))))
  );
}
export function informationIssue(p: Report) {
  const a = p.otherInformation;
  if (!a) return "";
  const documents = a.documents,
    checks = documents.flatMap((d) => d.checks);
  if (
    new Set(documents.map((d) => d.id)).size !== documents.length ||
    new Set(checks.map((c) => c.id)).size !== checks.length
  )
    return "Use distinct document and comparison IDs.";
  if (checks.length > 500) return "Use at most 500 comparisons per report.";
  if (!p.ready) return "";
  if (!a.arrangements || !documents.length)
    return "Identify the annual report documents and agree timing with management.";
  if (a.mandated && !a.legalBasis)
    return "Record the law or regulation requiring the Other Information section.";
  const titles = new Set<string>();
  for (const [i, d] of documents.entries()) {
    const prefix = "Document " + (i + 1) + " · ";
    if (!d.title || titles.has(d.title.toLowerCase()))
      return prefix + "Identify each document with a distinct title.";
    titles.add(d.title.toLowerCase());
    if (!d.received) {
      if (
        d.doc ||
        d.reference ||
        d.work ||
        d.knowledge ||
        d.concerns ||
        d.checks.length ||
        d.outcome !== "Pending" ||
        d.description ||
        d.investigation ||
        d.correction ||
        d.escalation ||
        d.response
      )
        return (
          prefix +
          "Record the receipt date for completed work or remove the receipt details."
        );
      if (
        !d.owner ||
        !d.due ||
        !p.reportDate ||
        d.due <= p.reportDate ||
        !d.request
      )
        return (
          prefix +
          "Document the written representation request, follow-up owner and due date after the proposed report date."
        );
      continue;
    }
    if (!p.reportDate || d.received > p.reportDate)
      return (
        prefix +
        "Use the position at the proposed report date. Record subsequent work separately."
      );
    if (!d.doc && !d.reference)
      return (
        prefix +
        "Retain the final version as a PDF or provide its file reference."
      );
    if (!d.work || !d.knowledge)
      return (
        prefix +
        "Document reading, selected comparisons and consistency with audit knowledge."
      );
    if (d.outcome === "Pending")
      return prefix + "Conclude on the information received.";
    if (d.checks.some((c) => !c.page || !c.item || !c.line || !c.amount))
      return (
        prefix + "Complete each comparison, including the page and amount."
      );
    if (d.concerns && d.outcome === "Consistent")
      return prefix + "Evaluate the apparent inconsistency or misstatement.";
    if (d.outcome !== "Consistent" && !d.investigation)
      return (
        prefix + "Record discussion with management and further procedures."
      );
    if (
      ["Corrected other information", "Uncorrected other information"].includes(
        d.outcome,
      ) &&
      !d.correction
    )
      return (
        prefix + "Document the correction request and management response."
      );
    if (
      d.outcome === "Uncorrected other information" &&
      (!d.escalation || !d.description)
    )
      return (
        prefix +
        "Document escalation to governance, the requested correction and report wording."
      );
    if (
      d.outcome === "Financial report affected" ||
      d.outcome === "Understanding revised" ||
      d.outcome === "Corrected other information" ||
      d.outcome === "Uncorrected other information"
    ) {
      if (!d.response)
        return (
          prefix +
          "Record the action taken and evidence supporting the conclusion."
        );
    }
  }
  if (["Qualified", "Adverse"].includes(p.opinion) && !a.modification)
    return "Evaluate the impact of the modified opinion on other information.";
  if (
    a.limitation &&
    (!needsSection(p) ||
      !documents.some((d) => d.received) ||
      !(
        (p.opinion === "Qualified" && p.matter === "Evidence limitation") ||
        p.opinion === "Disclaimer"
      ))
  )
    return "Use limitation wording only for a relevant scope limitation and information received.";
  if (!a.conclusion)
    return "Conclude on other information and reporting implications.";
  return "";
}
export function informationSourceIssue(
  p: Report,
  lines: StatementLine[],
  listed?: boolean,
) {
  const a = p.otherInformation;
  if (!a || !p.ready) return "";
  if (
    (listed !== undefined && a.listed !== listed) ||
    (p.kam?.mandate === "Listed entity" && !a.listed) ||
    (a.listed && (!p.kam || p.kam.mandate === "Voluntary"))
  )
    return "Align listed status with Governance and Key audit matters.";
  const index = lineIndex(lines);
  for (const [i, d] of a.documents.entries())
    for (const [j, c] of d.checks.entries()) {
      const prefix = "Document " + (i + 1) + ", comparison " + (j + 1) + " · ";
      const { difference } = compareItem(c, index);
      if (difference === undefined)
        return prefix + "Select a current financial statement line and amount.";
      if (difference !== 0n) {
        if (!c.explanation)
          return prefix + "Investigate and explain the difference.";
        if (d.outcome === "Consistent")
          return prefix + "Choose a conclusion addressing the difference.";
      }
    }
  return "";
}
// Render only report-facing titles, descriptions and applicable limitation wording.
export function informationSections(p: Report): string[][] {
  const a = p.otherInformation;
  if (!a || !needsSection(p)) return [];
  const obtained = a.documents.filter((d) => d.received),
    expected = a.documents.filter((d) => !d.received);
  const paragraphs = [
    "Management is responsible for the other information in the annual report. It excludes the financial report and our auditor’s report.",
  ];
  if (obtained.length)
    paragraphs.push(
      "By the date of this report we obtained the following other information — " +
        obtained.map((d) => d.title).join(", ") +
        ".",
    );
  if (expected.length && (a.listed || a.mandated))
    paragraphs.push(
      "We expect to receive the following information after the date of this report — " +
        expected.map((d) => d.title).join(", ") +
        ".",
    );
  paragraphs.push(
    "Our opinion on the financial report does not cover the other information. We express no audit opinion or other assurance conclusion on it.",
    "We are responsible for reading the other information and considering whether it is materially inconsistent with the financial report or our knowledge gained in the audit, or otherwise appears materially misstated.",
  );
  if (obtained.length) {
    paragraphs.push(
      "We must report any material misstatement identified in the other information obtained by the date of this report that remains uncorrected.",
    );
    const errors = obtained.filter(
      (d) => d.outcome === "Uncorrected other information",
    );
    if (a.limitation) paragraphs.push(a.limitation);
    if (errors.length)
      for (const d of errors)
        paragraphs.push(
          "Uncorrected material misstatement in " +
            d.title +
            " — " +
            d.description,
        );
    else if (!a.limitation)
      paragraphs.push("We have nothing to report in this regard.");
  }
  if (expected.length && (a.listed || a.mandated))
    paragraphs.push(
      "If we identify a material misstatement when we read the remaining information, we must communicate it to those charged with governance and take appropriate action.",
    );
  return [["Other Information", paragraphs.join("\n\n")]];
}
