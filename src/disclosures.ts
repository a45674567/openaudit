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
const item = z.strictObject({
  topic: z.string(),
  status: disposition,
  reference: z.string().trim().min(1).max(400),
});
export const disclosure = z
  .strictObject({
    template: z.enum(["Company · AASB 1060", "Charity", "Association"]),
    report: z.uuid(),
    preparer: z.string().trim().min(1).max(160),
    items: z.array(item).length(15),
  })
  .refine(
    (d) =>
      d.items.every(
        (v, i) =>
          v.topic === prompts(d.template)[i] &&
          (i !== 0 || v.status === "Included"),
      ),
    "Document eligibility first and assess every topic.",
  );
export function disclosureText(data: z.infer<typeof disclosure>) {
  return data.items
    .map((v) => v.topic + " · " + v.status + " · " + v.reference)
    .join("\n");
}
