import { riskSchema, type Step } from "./risk.ts";
import { uuid, decimal } from "./core.ts";
import type { Financial } from "./financial.ts";
import { z } from "zod";

export const methodKey = "org.openaudit.tailoring";
export const designKey = "org.openaudit.design";
export const library = {
  Inventory: [
    [
      "Existence",
      "Attend the physical count and trace independent counts to final records.",
    ],
    [
      "Accuracy",
      "Agree sampled unit costs to supplier invoices and test overhead allocation.",
    ],
    [
      "Valuation and allocation",
      "Review ageing and inspect damaged and obsolete stock.",
    ],
    [
      "Valuation and allocation",
      "Compare carrying value with net realisable value using subsequent sales less costs to complete and sell.",
    ],
    [
      "Cut-off",
      "Trace receipts and dispatches immediately before and after period end.",
    ],
    [
      "Presentation",
      "Check the inventory policy, write-downs, pledged assets and note disclosures.",
    ],
  ],
  Cash: [
    ["Existence", "Control bank confirmations and inspect replies."],
    [
      "Completeness",
      "Reperform reconciliations and trace outstanding items to clearance.",
    ],
  ],
  Receivables: [
    ["Existence", "Confirm customer balances or inspect subsequent receipts."],
    [
      "Valuation and allocation",
      "Challenge loss assumptions against aged debts and receipts.",
    ],
  ],
  Revenue: [
    ["Occurrence", "Trace invoices to contracts and evidence of performance."],
    [
      "Cut-off",
      "Compare dispatch and acceptance dates with recognised revenue.",
    ],
  ],
  Purchases: [
    [
      "Completeness",
      "Search subsequent payments and unmatched receipts for unrecorded liabilities.",
    ],
    ["Occurrence", "Match orders, receipts and invoices to approved payments."],
  ],
  Assets: [
    ["Existence", "Inspect selected additions and evidence of title."],
    [
      "Valuation and allocation",
      "Recalculate depreciation and assess impairment indicators.",
    ],
  ],
  Leases: [
    [
      "Completeness",
      "Search recurring expense payments for omitted arrangements.",
    ],
    [
      "Accuracy",
      "Recalculate the liability using contractual payments and the assessed rate.",
    ],
  ],
  Payroll: [
    [
      "Occurrence",
      "Trace employees to authorised personnel records and payment instructions.",
    ],
    ["Accuracy", "Recompute gross pay, deductions and employer contributions."],
  ],
  Investments: [
    [
      "Rights and obligations",
      "Obtain custody confirmations and inspect restrictions.",
    ],
    [
      "Valuation and allocation",
      "Compare valuations to independent prices and investigate illiquidity.",
    ],
  ],
  Debt: [
    [
      "Completeness",
      "Reconcile lender confirmations and inspect security agreements.",
    ],
    [
      "Classification",
      "Reassess covenant compliance and current classification.",
    ],
  ],
  Taxation: [
    [
      "Accuracy",
      "Reconcile taxable income adjustments and tax balances to supporting schedules.",
    ],
    [
      "Valuation and allocation",
      "Assess recoverability of deferred tax assets.",
    ],
  ],
  Equity: [
    [
      "Rights and obligations",
      "Reconcile share movements to registers and resolutions.",
    ],
    ["Presentation", "Inspect distribution restrictions and disclosures."],
  ],
  "IT controls": [
    [
      "Completeness",
      "Inspect provisioning and removal for sampled staff changes.",
    ],
    [
      "Accuracy",
      "Trace production changes to approval, testing and deployment logs.",
    ],
  ],
} satisfies Record<string, [Step["assertion"], string][]>;
export type Area = keyof typeof library;
export function tailor(
  area: Area,
  include: number[],
  reason: string,
  owner: string,
  significant: boolean,
  outsourced: boolean,
) {
  const choices: [Step["assertion"], string][] = [...library[area]];
  if (outsourced)
    choices.push([
      "Completeness",
      "Assess outsourced processing, service reports and complementary user controls.",
    ]);
  const selected = new Set(include);
  if (
    !reason.trim() ||
    !owner.trim() ||
    !selected.size ||
    include.some((i) => !Number.isInteger(i) || i < 0 || i >= choices.length)
  )
    throw Error("Select procedures and explain tailoring and any exclusions.");
  const steps = choices.flatMap(([assertion, procedure], i) =>
    selected.has(i)
      ? [
          {
            id: uuid(),
            assertion,
            procedure,
            owner,
            method:
              area === "IT controls" ? "Test of controls" : "Test of details",
            timing: "Period end",
          },
        ]
      : [],
  );
  const omitted = choices.flatMap(([, text], i) =>
    selected.has(i) ? [] : [text],
  );
  const payload = riskSchema.parse({
    kind: "risk",
    area,
    owner,
    description:
      area === "Inventory"
        ? "Inventory may be overstated through incorrect costing or failure to write down impaired items."
        : "Risk of material misstatement · " + area,
    assessment: significant ? "Significant" : "Moderate",
    likelihood: "Moderate",
    magnitude: significant ? "High" : "Moderate",
    fraud: false,
    rationale: [
      reason,
      "Programme AU-1 · outsourced processing " + (outsourced ? "yes" : "no"),
      ...omitted.map((t) => "Excluded · " + t),
    ].join("\n"),
    controls: "",
    assertions: [...new Set(steps.map((s) => s.assertion))],
    steps,
    ready: false,
    retirement: "",
  });
  return {
    payload,
    selection: {
      version: "AU-1",
      area,
      significant,
      outsourced,
      omitted,
      reason,
    },
  };
}

export const designSchema = z.object({
  title: z.string().trim().min(1).max(150),
  body: z.string().trim().min(1).max(4000),
  condition: z.enum(["Always", "Non-zero", "Movement"]),
  caption: z.string().max(160),
  local: z.string().max(2000),
  version: z.int().positive(),
});
export type Design = z.infer<typeof designSchema>;
export function renderDesign(input: Design, s?: Financial) {
  const d = designSchema.parse(input);
  const f = s?.figures.find((f) => f.caption === d.caption);
  if (!f && (d.condition !== "Always" || d.caption || /[{}]/.test(d.body)))
    throw Error("Choose a reviewed financial caption.");
  const values = f
    ? {
        current: decimal(BigInt(f.current)),
        prior: decimal(BigInt(f.prior)),
        movement: decimal(BigInt(f.current) - BigInt(f.prior)),
        caption: f.caption,
      }
    : null;
  const applies =
    d.condition === "Always" ||
    (d.condition === "Non-zero" ? f!.current !== "0" : f!.current !== f!.prior);
  if (/[{}]/.test(d.body.replace(/\{(current|prior|movement|caption)\}/g, "")))
    throw Error("Use only the supported financial fields.");
  const rendered = d.body.replace(
    /\{(current|prior|movement|caption)\}/g,
    (_, field: keyof NonNullable<typeof values>) => values![field],
  );
  const text = [
    applies
      ? rendered
      : "Section omitted · " + d.condition + " condition not met.",
    d.local,
    f ? "Source · " + s!.name + " · " + s!.basis.join(" / ") : "",
  ]
    .filter(Boolean)
    .join("\n");
  if (text.length > 10000) throw Error("Shorten the calculated text.");
  return text;
}
