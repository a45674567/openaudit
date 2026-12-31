import {
  otherInformationSchema,
  informationIssue,
  informationRefs,
  informationSourceIssue,
  informationSections,
  validateCopies,
} from "./other-information.ts";
import {
  kamSchema,
  kamIssue,
  kamSourceIssue,
  kamSections,
  suppressed,
} from "./kam.ts";
import type { Services, Procedures } from "./procedures.ts";
import type { Governance } from "./governance.ts";
import { claimsReportIssue, type Claims } from "./claims.ts";
import { lawsReportIssue, type Laws } from "./laws.ts";
import { disclaimer, type Representations } from "./representations.ts";
import { z } from "zod";
import type { Event } from "./core.ts";
import { adjusted, type Register } from "./misstatements.ts";
import type { Closing } from "./closing.ts";
import type { Lead } from "./leads.ts";
import type { Inputs } from "./balance.ts";

export const classes = [
  "Unassigned",
  "Cash",
  "Other current assets",
  "Non-current assets",
  "Current liabilities",
  "Non-current liabilities",
  "Equity",
  "Revenue",
  "Expenses",
  "Other comprehensive income",
] as const;
export const topics = [
  "Reporting framework and accounting policies",
  "Comparatives and consistency",
  "Estimates and significant judgements",
  "Related parties",
  "Commitments and contingencies",
  "Going concern and liquidity",
  "Events after period end",
  "Other applicable disclosures",
] as const;
export const findings = [
  "Pending",
  "Checked",
  "Deficiency",
  "Not applicable",
] as const;
export const matters = [
  "Undecided",
  "No material issue",
  "Material misstatement",
  "Evidence limitation",
  "Multiple uncertainties",
] as const;
export const opinions = [
  "Undecided",
  "Unmodified",
  "Qualified",
  "Adverse",
  "Disclaimer",
] as const;
export const cashFields = {
  operating: "Operating cash flows",
  investing: "Investing cash flows",
  financing: "Financing cash flows",
  exchange: "Exchange effects",
  owners: "Net owner transactions",
};
export const priorFields = {
  openingCash: "Opening cash",
  openingEquity: "Opening equity",
  ...cashFields,
};
const note = z.string().trim().max(5000);
const field = z.string().trim().max(240);
const cents = z
  .string()
  .regex(/^(0|-?[1-9]\d{0,37})$/)
  .nullable();
const flows = z.object({
  operating: cents,
  investing: cents,
  financing: cents,
  exchange: cents,
  owners: cents,
});
const ref = z.uuid().nullable();
const record = z.object({
  kind: z.literal("report"),
  ready: z.boolean(),
  lead: ref,
  balance: ref,
  register: ref,
  closing: ref,
  otherInformation: otherInformationSchema.optional(),
  kam: kamSchema.optional(),
  services: z.uuid().optional(),
  procedures: z.uuid().optional(),
  governanceRevision: z.uuid().optional(),
  claims: z.uuid().optional(),
  laws: z.uuid().optional(),
  representations: z.uuid().optional(),
  related: z.uuid().optional(),
  group: z.uuid().optional(),
  estimates: z
    .array(z.uuid())
    .min(1)
    .max(10000)
    .refine(
      (ids) => ids.every((id, i) => !i || id > ids[i - 1]),
      "Use unique sorted estimate revisions.",
    )
    .optional(),
  mapping: z
    .array(
      z.object({
        caption: z.string().trim().min(1).max(160),
        section: z.enum(classes),
      }),
    )
    .max(10000),
  current: flows,
  prior: flows.extend({ openingCash: cents, openingEquity: cents }),
  movementSource: note,
  cashExplanation: note,
  checks: z
    .array(
      z.object({
        topic: z.enum(topics),
        finding: z.enum(findings),
        reference: note,
      }),
    )
    .length(topics.length),
  framework: field,
  recipient: field,
  periodEnd: z.iso.date().nullable(),
  reportDate: z.iso.date().nullable(),
  matter: z.enum(matters),
  pervasive: z.boolean(),
  opinion: z.enum(opinions),
  rationale: note,
  basis: note,
  governance: note,
  independence: note,
  uncertainty: z.enum(["Not selected", "Adequate", "Inadequate"]),
  uncertaintyNote: note,
  emphasis: note,
  emphasisRef: field,
  other: note,
  eligibility: note,
  management: note,
  auditor: note,
});
export type Report = z.infer<typeof record>;
export function reportTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 4).toString(16) + eng.slice(1);
}
export function reportRefs(p: Report) {
  return [
    p.lead,
    p.balance,
    p.register,
    p.closing,
    p.services,
    p.procedures,
    p.governanceRevision,
    p.claims,
    p.laws,
    p.representations,
    p.related,
    p.group,
    ...informationRefs(p),
    ...(p.estimates ?? []),
  ].filter((v): v is string => !!v);
}
export function opinionGuide(
  p: Pick<Report, "matter" | "pervasive">,
): Report["opinion"] {
  switch (p.matter) {
    case "No material issue":
      return "Unmodified";
    case "Material misstatement":
      return p.pervasive ? "Adverse" : "Qualified";
    case "Evidence limitation":
      return p.pervasive ? "Disclaimer" : "Qualified";
    case "Multiple uncertainties":
      return "Disclaimer";
    default:
      return "Undecided";
  }
}
export function reportIssue(p: Report) {
  if (new Set(p.mapping.map((v) => v.caption)).size !== p.mapping.length)
    return "Map each caption once.";
  if (p.checks.some((v, i) => v.topic !== topics[i]))
    return "Use the complete disclosure checklist in order.";
  if (!!p.lead !== !!p.balance || (!p.lead && p.mapping.length))
    return "Choose the corresponding trial balance and lead schedule.";
  if (p.periodEnd && p.reportDate && p.reportDate < p.periodEnd)
    return "The proposed report date cannot precede period end.";
  if (
    p.pervasive &&
    !["Material misstatement", "Evidence limitation"].includes(p.matter)
  )
    return "Select a misstatement or evidence limitation before assessing pervasiveness.";
  const assessment = kamIssue(p) || informationIssue(p);
  if (assessment) return assessment;
  if (!p.ready) return "";
  if (
    !p.lead ||
    !p.mapping.length ||
    p.mapping.some((m) => m.section === "Unassigned")
  )
    return "Classify every lead schedule caption.";
  if (
    [...Object.values(p.current), ...Object.values(p.prior)].includes(null) ||
    !p.movementSource
  )
    return "Complete both periods of cash flows and equity movements, including zeros, and record the source.";
  if (p.checks.some((c) => c.finding === "Pending" || !c.reference))
    return "Review every disclosure and document its reference or reason.";
  if (!p.framework || !p.recipient || !p.periodEnd || !p.reportDate)
    return "Complete the framework, addressee and reporting dates.";
  if (p.opinion === "Undecided" || opinionGuide(p) !== p.opinion)
    return "Reconcile your proposed opinion with the nature and extent of the matter.";
  if (
    !p.basis ||
    !p.governance ||
    !p.independence ||
    !p.rationale ||
    !p.management ||
    !p.auditor
  )
    return "Complete the opinion assessment, governance communication, basis, independence and responsibilities.";
  if (!!p.emphasis !== !!p.emphasisRef)
    return "Provide both the emphasis paragraph and financial report note reference.";
  if ((p.emphasis || p.other) && !p.eligibility)
    return "Document why each additional paragraph is appropriate under ASA 706.";
  return "";
}
export const reportSchema = record.superRefine((p, ctx) => {
  const message = reportIssue(p);
  if (message) ctx.addIssue({ code: "custom", message });
});

export type Sources = {
  lead: Lead;
  trial: Inputs["trial"];
  register?: Register;
  closing?: Closing;
  services?: Services;
  procedures?: Procedures;
  governance?: Governance;
  claims?: Claims;
  laws?: Laws;
  representations?: Representations;
  lastReturn?: string;
};
export function reportSources(
  p: Report,
  byId: Map<string, Event>,
): Sources | undefined {
  const lead = byId.get(p.lead ?? "")?.payload,
    balance = byId.get(p.balance ?? "")?.payload,
    register = byId.get(p.register ?? "")?.payload,
    services = byId.get(p.services ?? "")?.payload,
    procedures = byId.get(p.procedures ?? "")?.payload,
    governance = byId.get(p.governanceRevision ?? "")?.payload,
    claims = byId.get(p.claims ?? "")?.payload,
    laws = byId.get(p.laws ?? "")?.payload,
    representations = byId.get(p.representations ?? "")?.payload,
    group = byId.get(p.group ?? "")?.payload,
    closing = byId.get(p.closing ?? "")?.payload;
  if (
    lead?.kind !== "lead" ||
    !lead.ready ||
    lead.retirement ||
    balance?.kind !== "balance" ||
    lead.balance !== p.balance ||
    (p.register && (register?.kind !== "register" || !register.ready)) ||
    (p.closing && (closing?.kind !== "closing" || !closing.ready))
  )
    return;
  return {
    lead,
    trial: balance.trial,
    services: services?.kind === "services" ? services : undefined,
    procedures: procedures?.kind === "procedures" ? procedures : undefined,
    governance: governance?.kind === "governance" ? governance : undefined,
    claims: claims?.kind === "claims" ? claims : undefined,
    laws: laws?.kind === "laws" ? laws : undefined,
    representations:
      representations?.kind === "representations" ? representations : undefined,
    lastReturn:
      group?.kind === "group"
        ? group.components
            .map((c) => c.received ?? "")
            .sort()
            .at(-1)
        : undefined,
    register: register?.kind === "register" ? register : undefined,
    closing: closing?.kind === "closing" ? closing : undefined,
  };
}
export function presentationSign(
  section: Report["mapping"][number]["section"],
) {
  return [
    "Equity",
    "Revenue",
    "Current liabilities",
    "Non-current liabilities",
    "Other comprehensive income",
  ].includes(section)
    ? -1n
    : 1n;
}

export function mappedFigures(p: Report, src: Sources) {
  const journals = src.register ?? {
    items: [],
    kind: "register",
    ready: false,
    threshold: null,
    communication: "",
    qualitative: "",
    conclusion: "",
  };
  const { captions } = adjusted(
    journals,
    src.lead.balance,
    src.trial,
    src.lead,
  );
  const mapping = new Map(p.mapping.map((m) => [m.caption, m.section]));
  if (
    mapping.size !== captions.length ||
    captions.some((c) => !mapping.has(c.caption) || c.prior === null)
  )
    throw Error(
      "Match all current and comparative captions to the selected schedule.",
    );
  const values = new Map(captions.map((c) => [c.caption, c]));
  return p.mapping.map(({ caption, section }) => {
    const c = values.get(caption)!;
    const sign = presentationSign(section);
    return {
      caption: c.caption,
      section,
      current: c.adjusted * sign,
      prior: c.prior! * sign,
      change: c.change * sign,
    };
  });
}
export type Figure = ReturnType<typeof mappedFigures>[number];
export function statements(
  p: Pick<Report, "current" | "prior">,
  figures: Figure[],
) {
  const lines: {
    statement: string;
    label: string;
    current: bigint;
    prior: bigint;
    total: boolean;
    caption?: string;
  }[] = [];
  let title = "";
  function add(
    label: string,
    current: bigint,
    prior: bigint,
    total = true,
    caption?: string,
  ) {
    const row = {
      statement: title,
      label,
      current,
      prior,
      total,
      ...(caption ? { caption } : {}),
    };
    lines.push(row);
    return row;
  }
  function group(section: Figure["section"]) {
    let current = 0n,
      prior = 0n;
    for (const f of figures)
      if (f.section === section) {
        add(f.caption, f.current, f.prior, false, f.caption);
        current += f.current;
        prior += f.prior;
      }
    return { current, prior };
  }
  title = "Profit or loss and other comprehensive income";
  const income = group("Revenue"),
    expenses = group("Expenses");
  const result = add(
    "Profit or loss",
    income.current - expenses.current,
    income.prior - expenses.prior,
  );
  const oci = group("Other comprehensive income");
  const comprehensive = add(
    "Total comprehensive income",
    result.current + oci.current,
    result.prior + oci.prior,
  );
  title = "Financial position";
  const cash = group("Cash"),
    other = group("Other current assets"),
    fixed = group("Non-current assets");
  const assets = add(
    "Total assets",
    cash.current + other.current + fixed.current,
    cash.prior + other.prior + fixed.prior,
  );
  const short = group("Current liabilities"),
    long = group("Non-current liabilities");
  const liabilities = add(
    "Total liabilities",
    short.current + long.current,
    short.prior + long.prior,
  );
  const equity = group("Equity");
  add(
    "Current period comprehensive income",
    comprehensive.current,
    comprehensive.prior,
    false,
  );
  const closing = add(
    "Total equity",
    equity.current + comprehensive.current,
    equity.prior + comprehensive.prior,
  );
  const funding = add(
    "Total liabilities and equity",
    liabilities.current + closing.current,
    liabilities.prior + closing.prior,
  );
  const checks = [
    {
      label: "Financial position",
      current: assets.current - funding.current,
      prior: assets.prior - funding.prior,
    },
  ];
  if ([...Object.values(p.current), ...Object.values(p.prior)].includes(null))
    return { lines, checks, complete: false };
  const c = p.current,
    b = p.prior;
  title = "Changes in equity";
  const open = add(
    "Opening equity",
    closing.prior,
    BigInt(b.openingEquity!),
    false,
  );
  add(
    "Total comprehensive income",
    comprehensive.current,
    comprehensive.prior,
    false,
  );
  add("Net owner transactions", BigInt(c.owners!), BigInt(b.owners!), false);
  const end = add(
    "Closing equity",
    open.current + comprehensive.current + BigInt(c.owners!),
    open.prior + comprehensive.prior + BigInt(b.owners!),
  );
  checks.push({
    label: title,
    current: end.current - closing.current,
    prior: end.prior - closing.prior,
  });
  title = "Cash flows";
  const start = add("Opening cash", cash.prior, BigInt(b.openingCash!), false);
  let net = 0n,
    prior = 0n;
  for (const k of [
    "operating",
    "investing",
    "financing",
    "exchange",
  ] as const) {
    const flow = add(cashFields[k], BigInt(c[k]!), BigInt(b[k]!), false);
    net += flow.current;
    prior += flow.prior;
  }
  add("Net movement in cash", net, prior);
  const finish = add("Closing cash", start.current + net, start.prior + prior);
  checks.push({
    label: title,
    current: finish.current - cash.current,
    prior: finish.prior - cash.prior,
  });
  return { lines, checks, complete: true };
}
export function forecastGap(src: Sources, figures: Figure[]) {
  if (!src.closing) return null;
  return (
    BigInt(src.closing.opening) -
    figures.reduce(
      (total, f) => (f.section === "Cash" ? total + f.current : total),
      0n,
    )
  );
}
export function sourceIssue(p: Report, src: Sources) {
  const figures = mappedFigures(p, src);
  const communication = kamSourceIssue(p, src.governance);
  if (communication) return communication;
  if (!p.ready) return "";
  if (p.representations) {
    const r = src.representations;
    if (
      !r?.ready ||
      r.reportDate !== p.reportDate ||
      r.periodEnd !== p.periodEnd ||
      r.framework !== p.framework
    )
      return "Align the period, report date and framework with the written representations.";
    if (disclaimer(r) && p.opinion !== "Disclaimer")
      return "ASA 580 paragraph 20 requires a disclaimer of opinion. Reassess the evidence limitation and proposed opinion.";
  }
  if (
    p.governanceRevision &&
    (!src.governance?.ready ||
      src.governance.periodEnd !== p.periodEnd ||
      src.governance.reportDate !== p.reportDate)
  )
    return "Align the period and report date with the governance register.";
  for (const k of ["services", "procedures"] as const) {
    const r = src[k];
    if (
      p[k] &&
      (!r?.ready ||
        r.periodEnd !== p.periodEnd ||
        r.reportDate !== p.reportDate)
    )
      return (
        "Align the period and report date with " +
        (k === "services" ? "service organisations" : "analytical procedures") +
        "."
      );
  }
  if (
    src.services?.providers.some((s) => s.evidence === "Insufficient") &&
    p.matter !== "Evidence limitation"
  )
    return "Address insufficient service organisation evidence as an evidence limitation under ASA 705.";
  const issue =
    claimsReportIssue(p, src.claims) || lawsReportIssue(p, src.laws);
  if (issue) return issue;
  if (src.lastReturn && (!p.reportDate || p.reportDate < src.lastReturn))
    return "The proposed report date cannot precede component returns.";
  const { closing: c } = src;
  if (c && (p.periodEnd !== c.periodEnd || p.reportDate !== c.report))
    return "Align both reporting dates with Finalisation.";
  if (c?.conclusion === "Basis inappropriate" && p.opinion !== "Adverse")
    return "Reassess the inappropriate going concern basis and adverse opinion.";
  if (
    c?.conclusion === "Insufficient evidence" &&
    p.matter !== "Evidence limitation"
  )
    return "Address the going concern evidence limitation.";
  if (c?.conclusion === "Basis appropriate, material uncertainty") {
    if (p.uncertainty === "Not selected" || !p.uncertaintyNote)
      return "Assess the material uncertainty disclosure and record the note reference or omission.";
    if (p.uncertainty === "Inadequate" && p.matter !== "Material misstatement")
      return "Assess the inadequate going concern disclosure as a material misstatement.";
  } else if (p.uncertainty !== "Not selected" || p.uncertaintyNote)
    return "Review the uncertainty section against the current finalisation assessment.";
  const financials = statements(p, figures);
  const annual = informationSourceIssue(
    p,
    financials.lines,
    src.governance?.listed,
  );
  if (annual) return annual;
  const bad = financials.checks.find((r) => r.current || r.prior);
  if (bad) return "Reconcile " + bad.label + " for both periods.";
  if (forecastGap(src, figures) && !p.cashExplanation)
    return "Explain the opening forecast difference or revise Finalisation.";
  return "";
}
export function validateReport(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (p.kind !== "report" || e.target !== reportTarget(e.eng))
    throw Error("Invalid reporting target");
  validateCopies(p, e.eng, byId);
  for (const k of ["services", "procedures"] as const) {
    const id = p[k];
    if (id) {
      const v = byId.get(id);
      if (v?.eng !== e.eng || v.payload.kind !== k || !v.payload.ready)
        throw Error("Invalid " + k + " reference");
    }
  }
  if (p.governanceRevision) {
    const v = byId.get(p.governanceRevision);
    if (v?.eng !== e.eng || v.payload.kind !== "governance" || !v.payload.ready)
      throw Error("Invalid governance register reference");
  }
  if (p.claims) {
    const v = byId.get(p.claims);
    if (v?.eng !== e.eng || v.payload.kind !== "claims" || !v.payload.ready)
      throw Error("Invalid claims register reference");
  }
  if (p.laws) {
    const v = byId.get(p.laws);
    if (v?.eng !== e.eng || v.payload.kind !== "laws" || !v.payload.ready)
      throw Error("Invalid laws register reference");
  }
  if (p.representations) {
    const v = byId.get(p.representations);
    if (
      v?.eng !== e.eng ||
      v.payload.kind !== "representations" ||
      !v.payload.ready
    )
      throw Error("Invalid written representation reference");
  }
  if (p.related) {
    const v = byId.get(p.related);
    if (v?.eng !== e.eng || v.payload.kind !== "related" || !v.payload.ready)
      throw Error("Invalid report related party reference");
  }
  if (p.group) {
    const v = byId.get(p.group);
    if (
      v?.eng !== e.eng ||
      v.payload.kind !== "group" ||
      !v.payload.ready ||
      v.payload.balance !== p.balance
    )
      throw Error("Invalid report group reference");
  }
  const targets = new Set<string>();
  for (const id of p.estimates ?? []) {
    const v = byId.get(id);
    if (
      v?.payload.kind !== "estimate" ||
      !v.payload.ready ||
      targets.has(v.target)
    )
      throw Error("Invalid report estimate reference");
    targets.add(v.target);
  }
  if (!p.lead && !p.ready && reportRefs(p).length === informationRefs(p).length)
    return;
  const src = reportSources(p, byId);
  if (!src) throw Error("Invalid reporting sources");
  const issue = sourceIssue(p, src);
  if (issue) throw Error(issue);
}

export function reportSections(p: Report, name: string) {
  const heading =
    p.opinion === "Unmodified"
      ? "Opinion"
      : p.opinion === "Disclaimer"
        ? "Disclaimer of Opinion"
        : p.opinion + " Opinion";
  const subject =
    (p.group
      ? "the consolidated financial report of "
      : "the financial report of ") +
    name +
    " for the period ended " +
    p.periodEnd;
  const scope =
    "The financial report comprises the statement of financial position, the statements of profit or loss and other comprehensive income, changes in equity and cash flows, and the accompanying notes.";
  const wording =
    p.opinion === "Disclaimer"
      ? "We were engaged to audit " +
        subject +
        ". We do not express an opinion because of the significance of the matters described in the basis below."
      : "We have audited " +
        subject +
        ". In our opinion, " +
        (p.opinion === "Qualified"
          ? "except for the " +
            (p.matter === "Evidence limitation"
              ? "possible effects"
              : "effects") +
            " of the matter described in the basis below, "
          : "") +
        "the financial report " +
        (p.opinion === "Adverse" ? "does not present" : "presents") +
        " fairly, in all material respects, the financial position, financial performance and cash flows of " +
        name +
        " in accordance with " +
        p.framework +
        ".";
  const sections = [
    [heading, wording + " " + scope],
    ["Basis for " + heading, p.basis + "\n" + p.independence],
  ];
  if (p.uncertainty === "Adequate")
    sections.push([
      "Material Uncertainty Related to Going Concern",
      p.uncertaintyNote +
        " The conditions described there indicate a material uncertainty that may cast significant doubt on the entity’s ability to continue as a going concern." +
        (p.opinion === "Disclaimer"
          ? ""
          : " Our opinion is not modified in respect of this matter."),
    ]);
  sections.push(...kamSections(p));
  if (p.emphasis)
    sections.push([
      "Emphasis of Matter",
      p.emphasisRef +
        " — " +
        p.emphasis +
        (p.opinion === "Disclaimer"
          ? ""
          : " Our opinion is not modified in respect of this matter."),
    ]);
  if (p.other) sections.push(["Other Matter", p.other]);
  sections.push(...informationSections(p));
  sections.push(
    ["Management’s responsibilities for the financial report", p.management],
    [
      "Auditor’s responsibilities",
      p.auditor +
        (p.kam && !suppressed(p) && p.opinion !== "Disclaimer"
          ? " From matters communicated to those charged with governance, we identify those of most significance in the current audit as key audit matters. We describe them unless public disclosure is prohibited or, in extremely rare circumstances, the expected adverse consequences outweigh the public interest benefits."
          : "") +
        (p.group && p.opinion !== "Disclaimer"
          ? " We are responsible for directing, supervising and reviewing the group audit work and remain solely responsible for our audit opinion."
          : ""),
    ],
  );
  return sections;
}
