import { z } from "zod";
import type { Report } from "./reporting.ts";
import type { Governance } from "./governance.ts";

export const mandates = [
  "Voluntary",
  "Listed entity",
  "Law or regulation",
] as const;
export const outcomes = [
  "Undecided",
  "No significant attention",
  "Significant attention only",
  "Describe in report",
  "Disclosure prohibited",
  "Exceptional omission",
] as const;
const note = z.string().trim().max(4000);
const candidate = z.object({
  id: z.uuid(),
  source: z.uuid().nullable(),
  title: z.string().trim().max(240),
  attention: note,
  outcome: z.enum(outcomes),
  reasoning: note,
  restriction: note,
  publicStatus: z.enum(["Unknown", "Disclosed", "Not disclosed"]),
  disclosure: note,
  noDisclosure: z.boolean(),
  why: note,
  how: note,
});
export const kamSchema = z.object({
  mandate: z.enum(mandates),
  basis: note,
  risks: note,
  judgements: note,
  events: note,
  candidates: z.array(candidate).max(100),
  conclusion: note,
  notice: z.uuid().nullable(),
  record: note,
});
export type Kam = z.infer<typeof kamSchema>;
export type Candidate = z.infer<typeof candidate>;
export function newKam(listed = false): Kam {
  return {
    mandate: listed ? "Listed entity" : "Voluntary",
    basis: "",
    risks: "",
    judgements: "",
    events: "",
    candidates: [],
    conclusion: "",
    notice: null,
    record: "",
  };
}
export function newCandidate(id: string): Candidate {
  return {
    id,
    source: null,
    title: "",
    attention: "",
    outcome: "Undecided",
    reasoning: "",
    restriction: "",
    publicStatus: "Unknown",
    disclosure: "",
    noDisclosure: false,
    why: "",
    how: "",
  };
}
export function suppressed(p: Report) {
  return p.opinion === "Disclaimer" && p.kam?.mandate !== "Law or regulation";
}
export function crossReferences(p: Report) {
  const refs = [];
  if (p.opinion === "Qualified" || p.opinion === "Adverse")
    refs.push("Basis for " + p.opinion + " Opinion");
  if (p.opinion === "Disclaimer" && !suppressed(p))
    refs.push("Basis for Disclaimer of Opinion");
  if (p.uncertainty === "Adequate")
    refs.push("Material Uncertainty Related to Going Concern");
  return refs;
}
export function kamIssue(p: Report) {
  const k = p.kam;
  if (!k) return "";
  if (new Set(k.candidates.map((c) => c.id)).size !== k.candidates.length)
    return "Use distinct candidate IDs.";
  if (!p.governanceRevision && (k.notice || k.candidates.some((c) => c.source)))
    return "Link the governance register before selecting communications.";
  if (!p.ready) return "";
  if (!k.basis)
    return "Document the basis for applying ASA 701 and any legal reporting requirement.";
  if (suppressed(p))
    return k.conclusion
      ? ""
      : "Document why the disclaimer precludes a Key Audit Matters section.";
  if (!k.risks || !k.judgements || !k.events)
    return "Assess risks, significant judgements and significant events under ASA 701.";
  const headings = new Set<string>();
  for (const [i, c] of k.candidates.entries()) {
    const prefix = "Matter " + (i + 1) + " · ";
    if (
      !c.source ||
      !c.title ||
      !c.attention ||
      c.outcome === "Undecided" ||
      !c.reasoning
    )
      return (
        prefix +
        "Link a governance communication and record the matter, attention, decision and rationale."
      );
    if (c.outcome === "Disclosure prohibited" && !c.restriction)
      return (
        prefix + "Identify the law or regulation precluding public disclosure."
      );
    if (
      c.outcome === "Exceptional omission" &&
      (c.publicStatus !== "Not disclosed" || !c.restriction)
    )
      return (
        prefix +
        "Confirm no public disclosure by the entity and weigh adverse consequences against the public interest."
      );
    if (c.outcome === "Describe in report") {
      if (!c.disclosure || !c.why || !c.how)
        return (
          prefix +
          "Provide the note reference or reason none applies, why the matter was significant and how it was addressed."
        );
      const heading = c.title.toLowerCase();
      if (headings.has(heading))
        return prefix + "Use a distinct report subheading.";
      headings.add(heading);
    }
  }
  if (!k.conclusion)
    return "Explain the final selection, including any determination that no further matters are reportable.";
  if (!k.notice || !k.record)
    return "Link and document communication of the final determination to governance.";
  return "";
}
// IDs are local to the exact governance revision, not top-level event IDs.
export function kamSourceIssue(p: Report, g?: Governance) {
  const k = p.kam;
  if (!k) return "";
  if (
    p.ready &&
    ((k.mandate === "Listed entity" && !g?.listed) ||
      (g?.listed && k.mandate === "Voluntary"))
  )
    return "Align the ASA 701 reporting basis with the listed entity status in Governance.";
  const delivered = new Map(
    g?.communications
      .filter((c) => c.audience === "Governance" && c.sent)
      .map((c) => [c.id, c.sent!]),
  );
  const final = k.notice && delivered.get(k.notice);
  if (k.notice && !final)
    return "Select a delivered governance communication for the final determination.";
  if (final && p.reportDate && final > p.reportDate)
    return "Communicate the determination by the proposed report date.";
  for (const c of k.candidates) {
    if (!c.source) continue;
    const sent = delivered.get(c.source);
    if (!sent)
      return "Select a delivered governance communication for each matter.";
    if (final && sent > final)
      return "The final determination cannot precede the source communication.";
  }
  return "";
}
// Build the public projection from an allowlist. Never include internal reasons or exclusions.
export function kamSections(p: Report): string[][] {
  if (!p.kam || suppressed(p)) return [];
  const selected = p.kam.candidates.filter(
    (c) => c.outcome === "Describe in report",
  );
  const refs = crossReferences(p);
  const intro = selected.length
    ? "In our professional judgement, the following matters were of most significance in our audit of the financial report for the current period. We addressed them as part of the audit as a whole and in forming our opinion. We express no separate opinion on these matters."
    : "We determined that there are no " +
      (refs.length ? "other " : "") +
      "key audit matters to communicate in our report.";
  const reference = refs.length
    ? "We refer to the " +
      refs.join(" and ") +
      " " +
      (refs.length === 1 ? "section" : "sections") +
      " for " +
      (refs.length === 1 ? "a key audit matter" : "key audit matters") +
      " reported separately. "
    : "";
  return [
    ["Key Audit Matters", reference + intro],
    ...selected.map((c) => [
      c.title,
      [
        ...(c.noDisclosure ? [] : ["Related disclosures · " + c.disclosure]),
        "Why the matter was significant\n" + c.why,
        "How we addressed it\n" + c.how,
      ].join("\n\n"),
      "subheading",
    ]),
  ];
}
