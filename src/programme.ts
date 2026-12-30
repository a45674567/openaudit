import {
  periodReview,
  type PeriodReview,
  editionSchema,
  triggers,
  type Edition,
} from "./methodology.ts";
import { checkRevisions } from "./format.ts";
// AU-2 is a replayable edition. Keep its rules and AU-1 starter wording
// stable when adding future editions so prior decisions can still be read.
import { z } from "zod";
import { current, uuid, type Event } from "./core.ts";
import { identity } from "./quality.ts";
import { library, type Area } from "./methods.ts";
import { riskSchema, type Risk, type Step } from "./risk.ts";

export const programmeKey = "org.openaudit.programme";
type Assertion = Step["assertion"];
type Scenario = {
  risk: string;
  question: string;
  response: [Assertion, string];
};
export const scenarios: Record<Area, Scenario> = {
  Cash: {
    risk: "Bank balances may include restricted funds or transfers recorded twice.",
    question: "Are there transfers between banks around year-end?",
    response: [
      "Cut-off",
      "Trace both sides of year-end transfers to bank statements and reconcile differences in clearing dates.",
    ],
  },
  Receivables: {
    risk: "Recorded debts may be disputed or unrecoverable.",
    question: "Are there disputed or overdue customer accounts?",
    response: [
      "Valuation and allocation",
      "Inspect disputed balances, post-year-end credits and subsequent collections. Reassess the loss allowance for exceptions.",
    ],
  },
  Revenue: {
    risk: "Recorded revenue may precede performance or overstate the consideration earned.",
    question: "Do sales include rebates, returns or variable consideration?",
    response: [
      "Accuracy",
      "Recompute accrued rebates and returns from contracts, subsequent credit notes and historical experience.",
    ],
  },
  Purchases: {
    risk: "Goods received before year-end may be omitted from payables.",
    question: "Are goods received before supplier invoices arrive?",
    response: [
      "Cut-off",
      "Trace open goods receipts across year-end to subsequent invoices and check the accrual period.",
    ],
  },
  Inventory: {
    risk: "Inventory may be overstated through incorrect costing or failure to write down impaired items.",
    question: "Is inventory held by a third party?",
    response: [
      "Rights and obligations",
      "Compare custody terms and third-party confirmations with the inventory listing. Investigate consignment and ownership differences.",
    ],
  },
  Assets: {
    risk: "Capitalised expenditure may include repairs or costs for assets already in use.",
    question: "Are projects under construction or recently commissioned?",
    response: [
      "Classification",
      "Inspect commissioning records, test additions against the capitalisation policy and check depreciation start dates.",
    ],
  },
  Leases: {
    risk: "Unrecorded terms or changes may distort lease obligations.",
    question: "Were lease terms modified or options reassessed?",
    response: [
      "Valuation and allocation",
      "Read amendments and recompute the revised term, discount rate and liability from the effective date.",
    ],
  },
  Payroll: {
    risk: "Unauthorised payments or omitted entitlements may misstate payroll.",
    question: "Do awards or enterprise agreements determine pay rates?",
    response: [
      "Accuracy",
      "Compare employee classifications with applicable pay schedules and recalculate overtime, allowances and leave.",
    ],
  },
  Investments: {
    risk: "Investments may be recorded at unsupported values or held for another party.",
    question: "Are any holdings unquoted?",
    response: [
      "Valuation and allocation",
      "Challenge model inputs against recent transactions and assess sensitivity to changes in unobservable inputs.",
    ],
  },
  Debt: {
    risk: "Borrowings or repayment obligations may be omitted or incorrectly classified.",
    question: "Do facilities contain financial covenants?",
    response: [
      "Classification",
      "Reperform covenant calculations at the relevant test dates. Inspect waiver timing and evaluate classification and disclosure.",
    ],
  },
  Taxation: {
    risk: "Differences between accounting and tax bases may be omitted or misstated.",
    question: "Are unused tax losses recognised as deferred tax assets?",
    response: [
      "Valuation and allocation",
      "Compare loss utilisation schedules with supportable taxable profit forecasts and inspect evidence of eligibility.",
    ],
  },
  Equity: {
    risk: "Equity movements or distributions may lack authority or be misclassified.",
    question: "Were new shares or convertible instruments issued?",
    response: [
      "Classification",
      "Inspect issue terms and resolutions, trace proceeds and evaluate any liability component separately.",
    ],
  },
  "IT controls": {
    risk: "Unauthorised access or changes may affect the completeness and accuracy of financial records.",
    question: "Can privileged users change financial data directly?",
    response: [
      "Occurrence",
      "Inspect privileged access assignments, sample direct changes and trace them to approvals and independent log reviews.",
    ],
  },
};
export const switches = {
  significant: "Significant risk",
  fraud: "Fraud risk",
  reliance: "Planned reliance on controls",
  outsourced: "Outsourced processing",
};
const profileSchema = z.strictObject({
  area: z.enum(Object.keys(library) as Area[]),
  exposure: z.boolean(),
  significant: z.boolean(),
  fraud: z.boolean(),
  reliance: z.boolean(),
  outsourced: z.boolean(),
});
export type Profile = z.infer<typeof profileSchema>;
export function recommendations(input: Profile, edition?: Edition) {
  const p = profileSchema.parse(input),
    scenario = scenarios[p.area];
  const rows: {
    key: string;
    trigger: string;
    assertion: Assertion;
    procedure: string;
    method: Step["method"];
  }[] = [];
  function add(
    key: string,
    trigger: string,
    [assertion, procedure]: [Assertion, string],
    method: Step["method"] = "Test of details",
  ) {
    rows.push({ key, trigger, assertion, procedure, method });
  }
  library[p.area].forEach((step, i) =>
    add(
      "base-" + (i + 1),
      p.area + " baseline",
      step,
      p.area === "IT controls" ? "Test of controls" : "Test of details",
    ),
  );
  if (p.exposure)
    add(
      "exposure",
      scenario.question,
      scenario.response,
      p.area === "IT controls" ? "Test of controls" : "Test of details",
    );
  if (p.significant)
    add("significant", switches.significant, [
      library[p.area][0][0],
      "Identify the highest-risk " +
        p.area.toLowerCase() +
        " items. Test the specific risk against independent evidence and resolve contradictory results.",
    ]);
  if (p.fraud)
    add("fraud", switches.fraud, [
      "Occurrence",
      p.area === "IT controls"
        ? "Inspect unusual privileged sessions and override logs. Corroborate business purpose and include an unpredictable selection."
        : "Inspect unusual " +
          p.area.toLowerCase() +
          " journals, overrides and post-close reversals. Corroborate the business purpose and include an unpredictable selection.",
    ]);
  if (p.reliance)
    add(
      "reliance",
      switches.reliance,
      [
        library[p.area][0][0],
        "Test operation of the key " +
          p.area.toLowerCase() +
          " control across the reliance period. Investigate deviations and revisit planned reliance.",
      ],
      "Test of controls",
    );
  if (p.outsourced)
    add("outsourced", switches.outsourced, [
      "Completeness",
      "Reconcile service provider outputs to the ledger and evaluate report scope, period gaps and complementary user controls.",
    ]);
  if (edition) {
    const source = editionSchema.parse(edition);
    if (source.area !== p.area)
      throw Error("Select the matching audit area for this methodology.");
    source.rules.forEach((rule, i) => {
      if (rule.when === "always" || p[rule.when])
        add(
          "firm-" + (i + 1),
          source.title + " · " + triggers[rule.when],
          [rule.assertion, rule.procedure],
          rule.method,
        );
    });
  }
  return rows;
}
const memo = z.string().trim().max(2000);
const basisSchema = z
  .strictObject({
    version: z.literal("AU-2"),
    profile: profileSchema,
    edition: editionSchema.optional(),
    periodReview: periodReview.optional(),
    reason: z.string().trim().min(1).max(5000),
    choices: z
      .array(
        z.strictObject({
          key: z.string(),
          step: z.uuid().nullable(),
          exclusion: memo,
        }),
      )
      .min(1)
      .max(20),
  })
  .refine((b) => {
    const approved = b.edition?.period;
    const checked = b.periodReview;
    return approved
      ? checked?.start === approved.start && checked.end === approved.end
      : !checked;
  }, "Confirm the engagement dates against the approved reporting period and explain applicability.");
type Basis = z.infer<typeof basisSchema>;
const record = z.strictObject({ basis: basisSchema, change: memo });
export function programmeInfo(e: Event) {
  const value = e.extensions?.[programmeKey];
  return value === undefined ? undefined : record.parse(value);
}
export function decisions(basis: Basis) {
  const expected = recommendations(basis.profile, basis.edition);
  const ids = new Set<string>();
  if (expected.length !== basis.choices.length)
    throw Error("Incomplete programme decisions.");
  const rows = expected.map((row, i) => {
    const choice = basis.choices[i];
    if (
      choice.key !== row.key ||
      (choice.step
        ? !!choice.exclusion || ids.has(choice.step)
        : !choice.exclusion)
    )
      throw Error("Explain every exclusion and use distinct procedure IDs.");
    if (choice.step) ids.add(choice.step);
    return { ...row, ...choice };
  });
  if (!ids.size) throw Error("Include at least one procedure.");
  return rows;
}
function initial(basis: Basis, owner: string) {
  const { area, significant, fraud } = basis.profile;
  const steps = decisions(basis).flatMap(
    ({ step, assertion, method, procedure }) =>
      step
        ? [
            {
              id: step,
              assertion,
              method,
              procedure,
              owner,
              timing: "Period end",
            },
          ]
        : [],
  );
  return riskSchema.parse({
    kind: "risk",
    area,
    owner,
    description: scenarios[area].risk,
    assessment: significant ? "Significant" : "Moderate",
    likelihood: "Moderate",
    magnitude: significant ? "High" : "Moderate",
    fraud,
    rationale: basis.reason,
    controls: "",
    assertions: [...new Set(steps.map((s) => s.assertion))],
    steps,
    ready: false,
    retirement: "",
  });
}
export function planDraft(
  profile: Profile,
  omit: Record<string, string>,
  reason: string,
  owner: string,
  edition?: Edition,
  review?: PeriodReview,
) {
  const rows = recommendations(profile, edition);
  if (!reason.trim() || !owner.trim())
    throw Error("Provide the assessment basis and owner.");
  if (
    Object.keys(omit).some(
      (k) => !rows.some((r) => r.key === k) || !omit[k].trim(),
    )
  )
    throw Error("Explain every excluded procedure.");
  const basis = basisSchema.parse({
    version: "AU-2",
    profile,
    ...(edition ? { edition } : {}),
    ...(review ? { periodReview: review } : {}),
    reason,
    choices: rows.map(({ key }) => ({
      key,
      step: Object.hasOwn(omit, key) ? null : uuid(),
      exclusion: omit[key] ?? "",
    })),
  });
  return {
    payload: initial(basis, owner),
    extensions: { [programmeKey]: { basis, change: "" } },
  };
}
export function departures(risk: Risk, basis: Basis) {
  const changes: string[] = [];
  const { profile } = basis;
  if ((risk.assessment === "Significant") !== profile.significant)
    changes.push("Significant risk assessment changed");
  if (risk.fraud !== profile.fraud) changes.push("Fraud assessment changed");
  const extra = new Set(risk.steps.map((s) => s.id));
  for (const row of decisions(basis)) {
    if (!row.step) continue;
    extra.delete(row.step);
    const current = risk.steps.find((s) => s.id === row.step);
    if (!current) changes.push("Removed · " + row.procedure);
    else if (
      current.assertion !== row.assertion ||
      current.procedure !== row.procedure ||
      current.method !== row.method
    )
      changes.push("Revised · " + row.procedure);
  }
  for (const step of risk.steps)
    if (extra.has(step.id)) changes.push("Added · " + step.procedure);
  return changes;
}
export function canUse(item: { e: Event; status: string; risk: Risk }) {
  return (
    item.risk.ready &&
    !item.risk.retirement &&
    item.status !== "Conflict" &&
    (!item.e.extensions?.[programmeKey] || item.status === "Reviewed")
  );
}
export function prepared(history: Event[], revision: Event, actor: string) {
  const byId = new Map(history.map((e) => [e.id, e]));
  const todo = [revision.id],
    seen = new Set<string>();
  while (todo.length) {
    const id = todo.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const e = byId.get(id);
    if (!e || identity(e.by) === identity(actor)) return true;
    todo.push(...e.parents);
  }
  return false;
}
export function touchesProgramme(e: Event) {
  const p = e.payload;
  return (
    e.extensions?.[programmeKey] !== undefined ||
    p.kind === "eng" ||
    p.kind === "risk" ||
    p.kind === "review" ||
    (p.kind === "paper" && !!p.response)
  );
}
// The engagement label is opaque. Never guess dates or AUASB effective dates from a year.
function matchPeriod(history: Event[], edition: Edition, eng?: string) {
  const period = edition.period;
  if (!period) return;
  const roots = history.filter(
    (e) => e.payload.kind === "eng" && (eng === undefined || e.eng === eng),
  );
  const root = roots[0]?.payload;
  if (
    roots.length !== 1 ||
    roots[0].target !== roots[0].eng ||
    root?.kind !== "eng" ||
    root.period.trim() !== period.label
  )
    throw Error(
      "Reporting period mismatch. This edition requires “" +
        period.label +
        "”. Check the engagement or request another edition.",
    );
}
// Do not reject historical plans simply because a later edition exists.
export function checkEdition(history: Event[], edition: Edition) {
  const candidate = editionSchema.parse(edition);
  if (!candidate.period)
    throw Error(
      "This legacy edition has no reporting period. Request a dated edition from the firm.",
    );
  matchPeriod(history, candidate);
  const { heads, approved } = current(history);
  for (const e of history) {
    if (e.payload.kind !== "risk" || e.parents.length) continue;
    const used = programmeInfo(e)?.basis.edition;
    if (!used) continue;
    const versions = heads.get(e.target);
    const head = versions?.length === 1 ? versions[0] : undefined;
    const retired =
      head?.payload.kind === "risk" &&
      head.payload.retirement &&
      approved.has(head.id);
    if (
      !retired &&
      used.period &&
      candidate.period &&
      (used.period.start !== candidate.period.start ||
        used.period.end !== candidate.period.end)
    )
      throw Error(
        "The approved dates differ from a reporting period already used in this engagement.",
      );
    if (used.series === candidate.series && candidate.edition < used.edition)
      throw Error(
        "This edition is older than one already used in the engagement.",
      );
    if (
      (used.revision === candidate.revision ||
        (used.series === candidate.series &&
          used.edition === candidate.edition)) &&
      JSON.stringify(used) !== JSON.stringify(candidate)
    )
      throw Error(
        "Conflicting methodology edition. Verify the file with the firm.",
      );
    if (used.series === candidate.series && used.area !== candidate.area)
      throw Error("The audit area changed within this series.");
  }
}
export function validateProgrammes(history: Event[]) {
  const targets = new Set<string>();
  for (const e of history) {
    if (e.extensions?.[programmeKey] === undefined) continue;
    if (e.payload.kind !== "risk") throw Error("Expected a tailored risk.");
    targets.add(e.target);
  }
  if (!targets.size) return;
  const byId = new Map(history.map((e) => [e.id, e]));
  const roots = new Map<string, Event>();
  const controlled = history.filter(
    (e) => e.payload.kind === "risk" && targets.has(e.target),
  );
  checkRevisions(controlled);
  for (const e of controlled)
    if (!e.parents.length) {
      if (roots.has(e.target)) throw Error("Duplicate programme origin.");
      roots.set(e.target, e);
    }
  const seen = new Set<string>();
  const editions = new Map<string, Edition>();
  const engagements = history.filter((e) => e.payload.kind === "eng");
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  for (const e of controlled) {
    const info = programmeInfo(e),
      p = e.payload,
      root = roots.get(e.target);
    if (
      !root ||
      !info ||
      p.kind !== "risk" ||
      !identity(e.by) ||
      e.eng !== root.eng ||
      p.area !== info.basis.profile.area ||
      !same(info.basis, programmeInfo(root)?.basis)
    )
      throw Error("Keep the original programme and decisions.");
    if (root === e) {
      const edition = info.basis.edition;
      if (edition) {
        matchPeriod(engagements, edition, e.eng);
        const prior = editions.get(edition.revision);
        if (prior && !same(prior, edition))
          throw Error("Inconsistent methodology revision.");
        editions.set(edition.revision, edition);
      }
      if (
        !p.owner ||
        info.change ||
        !same(riskSchema.parse(p), initial(info.basis, p.owner))
      )
        throw Error("Invalid programme draft.");
    } else {
      if (
        e.parents.some((id) => {
          const a = byId.get(id);
          return a?.payload.kind !== "risk" || a.target !== e.target;
        })
      )
        throw Error("Invalid programme revision ancestry.");
      if (
        p.ready &&
        !p.retirement &&
        departures(p, info.basis).length &&
        !info.change
      )
        throw Error("Explain the changes to the tailored programme.");
    }
    seen.add(e.id);
  }
  const approved = new Set<string>();
  for (const e of history) {
    const p = e.payload;
    if (p.kind === "review" && seen.has(p.revision)) {
      const r = byId.get(p.revision)!;
      if (
        !identity(e.by) ||
        !p.text.trim() ||
        e.target !== r.target ||
        e.eng !== r.eng ||
        r.payload.kind !== "risk" ||
        !r.payload.ready ||
        prepared(history, r, e.by)
      )
        throw Error("An independent auditor must review this programme.");
      approved.add(p.revision);
    }
  }
  for (const e of history) {
    const p = e.payload;
    if (
      p.kind === "paper" &&
      p.response &&
      seen.has(p.response.revision) &&
      !approved.has(p.response.revision)
    )
      throw Error("Obtain independent programme approval before linking work.");
  }
}
