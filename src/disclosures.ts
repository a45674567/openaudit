import { hash } from "./bytes.ts";
import type { Preparation } from "./accounts-pack.ts";
import type { Report } from "./reporting.ts";
import { z } from "zod";
export const disclosureKey = "org.openaudit.disclosure";
const common = [
  "Reporting entity, eligibility and applicable framework",
  "Comparative information and changes in policy",
  "Going concern and subsequent events",
  "Material judgements and estimation uncertainty",
  "Financial instruments, liquidity and commitments",
  "Tax balances and reconciliations",
  "Inventory and impairment",
  "Leases and fixed assets",
  "Employee benefits",
  "Related parties and key management",
  "Contingencies and provisions",
  "Group interests and transactions",
];
const extra = {
  "Company · AASB 1060": [
    "Public accountability and reporting tier",
    "Ownership, capital and dividends",
    "Auditor remuneration",
  ],
  Charity: [
    "ACNC reporting obligations and governing instrument",
    "Grants, donations and restricted funds",
    "Responsible people and service delivery",
  ],
  Association: [
    "Jurisdiction and reporting threshold",
    "Member contributions and reserve movements",
    "Office holders and transactions with members",
  ],
};
export type Framework = keyof typeof extra;
export const prompts = (name: Framework) => [...common, ...extra[name]];
export const disposition = z.enum([
  "Included",
  "Not applicable",
  "Outstanding",
]);

// Keep the 15-topic layout stable for earlier portable records.
export const profileOptions: Record<Framework, string[]> = {
  "Company · AASB 1060": [
    "For-profit private sector · no public accountability · Tier 2 elected",
    "Not-for-profit private sector · Tier 2 elected",
  ],
  Charity: [
    "ACNC · small",
    "ACNC · medium",
    "ACNC · large",
    "ACNC · special circumstances or exemption",
  ],
  Association: [
    "ACT",
    "NSW",
    "NT",
    "Queensland",
    "South Australia",
    "Tasmania",
    "Victoria",
    "Western Australia",
  ],
};
const additions: Record<Framework, string[]> = {
  "Company · AASB 1060": [
    "Loan breaches, lender rights and remedial action",
    "Supplier finance terms, balances and payment timing",
    "Imputation credits and restrictions on use",
  ],
  Charity: [
    "Annual Information Statement and financial report reconciliation",
    "Key management compensation and reporting exceptions",
    "Capital grants, unspent transfers and outstanding obligations",
  ],
  Association: [
    "Annual summary, annual meeting and lodgement obligations",
    "ACNC registration and any overlapping reporting relief",
    "Committee declaration and governing rule requirements",
  ],
};
const guidance: Record<Framework, string[]> = {
  "Company · AASB 1060": [
    "AASB 1060 ¶118",
    "AASB 1060 ¶119A onwards",
    "AASB 1060 ¶¶100–103",
  ],
  Charity: [
    "ACNC annual reporting",
    "ACNC remuneration guidance",
    "Check applicable basis, including AASB 1060 ¶¶233–235 for Tier 2",
  ],
  Association: [
    "Check the local regulator and tier",
    "Check the local regulator and ACNC conditions",
    "Check local law and the constitution",
  ],
};
export function questions(template: Framework) {
  const topics = [
    ...prompts(template),
    "Cash reconciliation, restricted cash and non-cash movements",
    "Date and authority for issue and material post-period events",
    "Complete statements, note cross-references and omitted information",
    ...additions[template],
  ];
  const hints = [
    "Assess the governing law, entity and reporting framework",
    "Consider comparatives, changes and corrections",
    "Check the assessment period and subsequent evidence",
    "Identify judgements and material estimates",
    "Reconcile exposures to agreements and cash forecasts",
    "Reconcile the tax charge and relevant tax positions",
    "For Tier 2, consider AASB 1060 ¶¶123–124 and any loss of service potential",
    "Check asset classes, changes and lease commitments",
    "Inspect entitlements and relevant plan disclosures",
    "Reconcile the related party register and compensation",
    "Assess uncertainty, exposure and any omissions",
    "Check consolidation scope and interests in other entities",
    ...{
      "Company · AASB 1060": [
        "AASB 1053 ¶¶11–13 and AASB 1060 scope",
        "Trace distributions and capital movements",
        "AASB 1060 ¶¶98–99",
      ],
      Charity: [
        "Check ACNC status, size and exceptions",
        "Trace restrictions and unspent amounts",
        "Check transactions with responsible people",
      ],
      Association: [
        "Document the jurisdiction, size test and reporting tier",
        "Reconcile receipts and restricted funds",
        "Check conflicts and registers",
      ],
    }[template],
    "For Tier 2, consider AASB 1060 ¶¶86–89",
    "For Tier 2, consider AASB 1060 ¶¶186–187",
    "For Tier 2, consider AASB 1060 ¶25 and the structure of notes",
    ...guidance[template],
  ];
  return topics.map((topic, i) => ({
    topic,
    hint: hints[i],
    required: [0, 12, 17].includes(i),
  }));
}

export const decisions = z.enum([
  "Unresolved",
  "Applicable",
  "Outside template",
]);
const assessment = z.strictObject({
  evidence: z
    .strictObject({
      accountsBy: z.string().trim().min(1).max(160),
      returns: z
        .array(
          z.strictObject({
            revision: z.uuid(),
            review: z.uuid(),
            topic: z.int().min(1).max(21),
            conclusion: z.string().trim().min(1).max(1000),
          }),
        )
        .max(500)
        .refine((v) => new Set(v.map((r) => r.revision)).size === v.length),
    })
    .optional(),
  edition: z.literal("AU-1"),
  start: z.iso.date(),
  end: z.iso.date(),
  profile: z.string().min(1).max(160),
  decision: decisions,
  authority: z.string().trim().min(1).max(300),
  rationale: z.string().trim().min(1).max(500),
  wording: z.string().regex(/^[0-9a-f]{64}$/),
});
const item = z.strictObject({
  topic: z.string(),
  status: disposition,
  reference: z.string().trim().max(400),
  note: z
    .strictObject({
      number: z.int().positive().max(10000),
      caption: z.string().min(1).max(160),
    })
    .optional(),
});
export const disclosure = z
  .strictObject({
    template: z.enum(["Company · AASB 1060", "Charity", "Association"]),
    report: z.uuid(),
    preparer: z.string().trim().min(1).max(160),
    assessment: assessment.optional(),
    items: z.array(item).max(21),
  })
  .refine((d) => {
    const a = d.assessment;
    if (!a)
      return (
        d.items.length === 15 &&
        d.items.every(
          (v, i) =>
            v.topic === prompts(d.template)[i] &&
            !!v.reference &&
            !v.note &&
            (i !== 0 || v.status === "Included"),
        )
      );
    const list = questions(d.template);
    return (
      a.start <= a.end &&
      (profileOptions[d.template].includes(a.profile) ||
        (a.profile === "Other or unresolved" && a.decision !== "Applicable")) &&
      d.items.length === list.length &&
      d.items.every(
        (v, i) =>
          v.topic === list[i].topic &&
          (v.status === "Outstanding" || !!v.reference) &&
          (!v.note || v.status === "Included") &&
          (!list[i].required || v.status !== "Not applicable"),
      )
    );
  }, "Check dates, template, references and reasons for exclusion.");
export type Disclosure = z.infer<typeof disclosure>;
export function disclosureOpen(d: Disclosure) {
  // Exclusions need their own rationale and independent workpaper review.
  // They must never qualify the template for export.
  if (d.assessment?.decision === "Outside template") return false;
  return (
    (!!d.assessment && d.assessment.decision !== "Applicable") ||
    d.items.some((v) => v.status === "Outstanding")
  );
}
export function checkDisclosureLinks(d: Disclosure, report: Report) {
  if (!d.assessment) return;
  if (report.periodEnd !== d.assessment.end)
    throw Error("Check disclosure period against the reporting revision.");
  for (const { note } of d.items)
    if (note && report.mapping[note.number - 1]?.caption !== note.caption)
      throw Error(
        "Check disclosure note number and caption against the reporting revision.",
      );
}

// Bind exactly the wording used by draftAccounts, independent of file
// whitespace, JSON key order and the name of the person running export.
export function wordingHash(d: Preparation) {
  return hash(
    new TextEncoder().encode(
      JSON.stringify([
        "AU-1",
        d.template,
        d.engagement,
        d.report,
        d.period,
        d.source,
        d.sourceHash,
        d.policies.map((s) => s.trim()),
        d.notes.map((n) => [n.caption, n.policy, n.text.trim()]),
      ]),
    ),
  );
}
export function disclosureText(d: Disclosure) {
  const a = d.assessment;
  const lines = d.items.map((v) =>
    [
      v.topic,
      v.status,
      v.note ? "Note " + v.note.number + " · " + v.note.caption : "",
      v.reference,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  if (a)
    lines.unshift(
      a.edition + " · " + a.profile + " · " + a.decision,
      a.start + " to " + a.end,
      a.authority,
      a.rationale,
      "Wording SHA-256 " + a.wording,
    );
  if (a?.evidence) {
    lines.push("Accounts prepared by " + a.evidence.accountsBy);
    for (const r of a.evidence.returns)
      lines.push(
        "Return " +
          r.revision +
          " · Review " +
          r.review +
          " · " +
          d.items[r.topic - 1].topic +
          " · " +
          r.conclusion,
      );
  }
  const full = lines.join("\n");
  return full.length <= 10000
    ? full
    : full.slice(0, 9800) +
        "\nSee Disclosure review and the Disclosure assessments sheet for all entries.";
}
