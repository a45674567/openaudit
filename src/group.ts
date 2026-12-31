import { z } from "zod";
import { trial, toCents, type Inputs } from "./balance.ts";
import type { Event } from "./core.ts";
import { levels } from "./materiality.ts";
import { identity } from "./quality.ts";

const note = z.string().trim().max(5000);
const name = z.string().trim().max(160);
const code = z
  .string()
  .regex(
    /^[A-Z0-9][A-Z0-9_-]{0,31}$/,
    "Use a unique uppercase component code.",
  );
const source = {
  source: z.string().trim().min(1).max(512),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
};
const amount = z
  .string()
  .regex(/^(0|[1-9]\d{0,15})$/)
  .nullable();
export const snapshotRef = z.strictObject({
  workspace: z.uuid(),
  period: name.min(1),
  revision: z.uuid(),
  review: z.uuid(),
});
type Snapshot = z.infer<typeof snapshotRef>;
export const recheckKey = "org.openaudit.component-recheck";
export const recheckActor = "Component return check";
const recheck = z.strictObject({
  version: z.literal(1),
  codes: z.array(code).min(1).max(100),
});
export function returnLabel(code: string, s: Snapshot) {
  return [
    "Reviewed component · " + code,
    s.period,
    s.workspace,
    "balance " + s.revision,
    "review " + s.review,
  ].join(" · ");
}
const component = z.object({
  code,
  name: name.min(1, "Name each component."),
  team: z.enum(["Group team", "Component auditor"]),
  auditor: name,
  performance: amount,
  reporting: amount,
  instructions: note,
  competence: note,
  sent: z.iso.date().nullable(),
  due: z.iso.date().nullable(),
  acknowledged: z.iso.date().nullable(),
  received: z.iso.date().nullable(),
  findings: note,
  review: note,
  paper: z.uuid().nullable(),
  data: z
    .object({ ...source, trial, snapshot: snapshotRef.optional() })
    .nullable(),
});
const line = z.object({
  journal: name.min(1),
  component: code,
  ...trial.element.shape,
  reason: note.min(1),
});
const adjustmentFile = z.object({
  ...source,
  lines: z.array(line).min(1).max(10000),
});
const record = z.object({
  kind: z.literal("group"),
  ready: z.boolean(),
  threshold: z.uuid().nullable(),
  balance: z.uuid().nullable(),
  trivial: amount,
  scope: note,
  risks: note,
  testing: note,
  communication: note,
  conclusion: note,
  resolution: note,
  components: z.array(component).max(100),
  adjustments: adjustmentFile.nullable(),
});
export type Group = z.infer<typeof record>;
export type Component = z.infer<typeof component>;
// Version 0.58 encoded the same identifiers in the display label.
// Parse from the right since a period label can itself contain a separator.
export function linkedReturn(c: Component) {
  const data = c.data;
  if (!data) return;
  if (data.snapshot) return data.snapshot;
  if (!data.source.startsWith("Reviewed component · ")) return;
  const fields = data.source.split(" · ");
  const parsed = snapshotRef.safeParse({
    period: fields.slice(2, -3).join(" · "),
    workspace: fields.at(-3),
    revision: fields.at(-2)?.slice(8),
    review: fields.at(-1)?.slice(7),
  });
  if (parsed.success && returnLabel(c.code, parsed.data) === data.source)
    return parsed.data;
}
export function reopenGroup(p: Group, codes: string[]): Group {
  const affected = new Set(codes);
  return {
    ...p,
    ready: false,
    conclusion: "",
    resolution: "",
    components: p.components.map((c) =>
      affected.has(c.code)
        ? {
            ...c,
            data: null,
            received: null,
            paper: null,
            review: "",
            findings: "",
          }
        : c,
    ),
  };
}
export function recheckCodes(e: Event) {
  const detail = e.extensions?.[recheckKey];
  return detail === undefined ? [] : recheck.parse(detail).codes;
}
export function verifyRecheck(e: Event, byId: Map<string, Event>) {
  const codes = recheckCodes(e);
  if (!codes.length) return;
  const parent = byId.get(e.parents[0]);
  const p = parent?.payload;
  if (
    e.by !== recheckActor ||
    e.parents.length !== 1 ||
    parent?.eng !== e.eng ||
    parent.target !== e.target ||
    p?.kind !== "group" ||
    new Set(codes).size !== codes.length ||
    codes.some((code) => !p.components.find((c) => c.code === code)?.data) ||
    JSON.stringify(e.payload) !== JSON.stringify(reopenGroup(p, codes))
  )
    throw Error("Invalid group recheck revision.");
}
type Lines = z.infer<typeof line>[];
export const groupNotes = {
  scope: "Group structure, component selection, access and aggregation risk",
  risks: "Group controls, fraud, related parties and going concern",
  testing:
    "Completeness, policies, period differences, eliminations, adjustments and bias testing",
  communication:
    "Matters raised with management and those charged with governance",
  conclusion:
    "Sufficiency of evidence, unresolved matters and reporting implications",
};
export const componentNotes = {
  competence:
    "Cooperation, competence, available time, ethics and independence",
  instructions: "Scope, risks, procedures, deadlines and two-way communication",
  findings:
    "Results, misstatements, fraud, subsequent events and ethical compliance",
  review: "Group direction, supervision, documentation reviewed and follow-up",
};
export function parseAdjustments(rows: string[][]) {
  const headers = [
    "journal",
    "component",
    "account",
    "opening",
    "closing",
    "reason",
  ];
  if (
    rows[0]?.map((v) => v.trim().toLowerCase()).join(",") !==
      headers.join(",") ||
    rows[0].length !== 6 ||
    rows.length < 2 ||
    rows.length > 10001
  )
    throw Error(
      "Provide journal, component, account, opening, closing and reason in order with 1 to 10,000 lines.",
    );
  return rows.slice(1).map((row, i) => {
    try {
      if (row.length !== 6 || row.includes("[formula]")) throw Error();
      const [journal, component, account, opening, closing, reason] = row.map(
        (v) => v.trim(),
      );
      return line.parse({
        journal,
        component,
        account,
        opening: toCents(opening),
        closing: toCents(closing),
        reason,
      });
    } catch {
      throw Error(
        "Check adjustment row " +
          (i + 2) +
          " for blank fields, formulas, invalid codes or amounts.",
      );
    }
  });
}
type Trial = Inputs["trial"];
type Pair = { opening: bigint; closing: bigint };
function sum(rows: Trial) {
  return rows.reduce(
    (a, r) => ({
      opening: a.opening + BigInt(r.opening),
      closing: a.closing + BigInt(r.closing),
    }),
    { opening: 0n, closing: 0n },
  );
}
function unbalanced(rows: Trial) {
  const t = sum(rows);
  return !!(t.opening || t.closing);
}
function journals(lines: Lines) {
  const entries = new Map<string, Lines>();
  for (const r of lines) {
    if (!entries.has(r.journal)) entries.set(r.journal, []);
    entries.get(r.journal)!.push(r);
  }
  return entries;
}
// Compare the union, preserving absent accounts even where their net is zero.
export function consolidate(p: Group, baseline: Trial) {
  return compareConsolidation(
    p.components.map((c) => c.data?.trial ?? []),
    p.adjustments?.lines ?? [],
    baseline,
  );
}
export function compareConsolidation(
  components: Trial[],
  adjustments: Trial,
  baseline: Trial,
) {
  const accounts = new Map<
    string,
    {
      components: Pair;
      adjustments: Pair;
      expected: Pair;
      source: boolean;
      target: boolean;
    }
  >();
  function add(rows: Trial, key: "components" | "adjustments" | "expected") {
    for (const r of rows) {
      let a = accounts.get(r.account);
      if (!a) {
        const zero = () => ({ opening: 0n, closing: 0n });
        a = {
          components: zero(),
          adjustments: zero(),
          expected: zero(),
          source: false,
          target: false,
        };
        accounts.set(r.account, a);
      }
      a[key].opening += BigInt(r.opening);
      a[key].closing += BigInt(r.closing);
      if (key === "expected") a.target = true;
      else a.source = true;
    }
  }
  for (const rows of components) add(rows, "components");
  add(adjustments, "adjustments");
  add(baseline, "expected");
  const rows = [...accounts.keys()].sort().map((account) => {
    const a = accounts.get(account)!;
    const opening =
      a.components.opening + a.adjustments.opening - a.expected.opening;
    const closing =
      a.components.closing + a.adjustments.closing - a.expected.closing;
    const status = !a.source
      ? "Missing input"
      : !a.target
        ? "Missing group account"
        : opening || closing
          ? "Difference"
          : "Agreed";
    return { account, ...a, opening, closing, status };
  });
  return { rows, exceptions: rows.filter((r) => r.status !== "Agreed").length };
}

function problem(p: Group) {
  if (new TextEncoder().encode(JSON.stringify(p)).byteLength > 25000000)
    return "Limit a group revision to 25 MB for sync.";
  const codes = new Set(p.components.map((c) => c.code));
  if (codes.size !== p.components.length)
    return "Component codes must be unique.";
  if (p.components.reduce((n, c) => n + (c.data?.trial.length ?? 0), 0) > 50000)
    return "Limit component imports to 50,000 accounts in total.";
  for (const c of p.components)
    if (
      c.data?.snapshot &&
      returnLabel(c.code, c.data.snapshot) !== c.data.source
    )
      return "Check the component snapshot and source label.";
  if (!p.ready) return "";
  if (p.components.length < 2) return "Include at least two components.";
  if (!p.threshold || !p.balance || p.trivial === null)
    return "Select materiality, set a clearly trivial amount and select the consolidated trial balance.";
  for (const c of p.components) {
    const prefix = c.code + " · ";
    if (!c.data || unbalanced(c.data.trial))
      return prefix + "Provide a balanced opening and closing trial balance.";
    if (
      !c.performance ||
      c.performance === "0" ||
      c.reporting === null ||
      BigInt(c.reporting) > BigInt(p.trivial)
    )
      return (
        prefix +
        "Set positive performance materiality and a reporting threshold no higher than the group clearly trivial amount."
      );
    if (
      !c.auditor ||
      !c.paper ||
      Object.keys(componentNotes).some(
        (k) => !c[k as keyof typeof componentNotes],
      )
    )
      return prefix + "Complete coordination, results and workpaper review.";
    if (!c.due || !c.received)
      return prefix + "Record the due and return dates.";
    if (
      c.team === "Component auditor" &&
      (!c.sent ||
        !c.acknowledged ||
        c.sent > c.due ||
        c.sent > c.acknowledged ||
        c.acknowledged > c.received)
    )
      return (
        prefix +
        "Record instructions by the due date, then acknowledgement and return in order."
      );
  }
  for (const [id, lines] of journals(p.adjustments?.lines ?? [])) {
    if (lines.some((l) => !codes.has(l.component)))
      return "Unknown component in journal " + id;
    if (lines.length < 2 || unbalanced(lines))
      return "Balance both periods of journal " + id;
  }
  for (const [k, label] of Object.entries(groupNotes))
    if (!p[k as keyof typeof groupNotes])
      return "Complete the assessment of " + label.toLowerCase() + ".";
  return "";
}
export const groupSchema = record.superRefine((p, ctx) => {
  const message = problem(p);
  if (message) ctx.addIssue({ code: "custom", message });
});
export function groupTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 6).toString(16) + eng.slice(1);
}
export function groupRefs(p: Group) {
  return [
    ...new Set(
      [p.threshold, p.balance, ...p.components.map((c) => c.paper)].filter(
        (v): v is string => !!v,
      ),
    ),
  ];
}
export function validateGroup(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (p.kind !== "group" || e.target !== groupTarget(e.eng) || !identity(e.by))
    throw Error("Invalid group target or preparer.");
  if (e.parents.length > 1 && !p.resolution)
    throw Error("Explain how the competing group revisions were reconciled.");
  const source = (id: string) => {
    const v = byId.get(id);
    return v?.eng === e.eng ? v.payload : undefined;
  };
  if (p.threshold) {
    const t = source(p.threshold);
    if (t?.kind !== "threshold") throw Error("Invalid group materiality.");
    const pm = BigInt(levels(t.benchmark, t.rate, t.performance).performance);
    if (p.ready) {
      if (BigInt(p.trivial!) > pm)
        throw Error(
          "Clearly trivial amount exceeds group performance materiality.",
        );
      for (const c of p.components)
        if (BigInt(c.performance!) >= pm)
          throw Error(
            c.code +
              " · Component performance materiality must be lower than group performance materiality.",
          );
    }
  }
  for (const c of p.components)
    if (c.paper) {
      const v = source(c.paper);
      if (v?.kind !== "paper" || !v.ready)
        throw Error(c.code + " · Invalid component workpaper.");
    }
  if (p.balance) {
    const b = source(p.balance);
    if (b?.kind !== "balance")
      throw Error("Invalid consolidated trial balance.");
    if (p.ready && (unbalanced(b.trial) || consolidate(p, b.trial).exceptions))
      throw Error(
        "Reconcile every opening and closing account to the consolidated trial balance.",
      );
  }
}
export function groupState(
  groups: Event[][],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
) {
  const versions = groups.find((g) => g[0].payload.kind === "group") ?? [];
  const e = versions[0],
    p = e?.payload.kind === "group" ? e.payload : undefined;
  function statusOf() {
    if (!p) return "Not started";
    if (versions.length !== 1) return "Conflict";
    if (recheckCodes(e).length) return "Reassess";
    if (!p.ready) return "Draft";
    if (groups.filter((g) => g[0].payload.kind === "threshold").length !== 1)
      return "Reassess";
    for (const id of groupRefs(p)) {
      const v = byId.get(id);
      const active = v && heads.get(v.target);
      if (
        !v ||
        active?.length !== 1 ||
        active[0].id !== id ||
        invalid.has(v.target)
      )
        return "Reassess";
      if (!approved.has(id)) return "Pending source review";
    }
    return approved.has(e.id) ? "Reviewed" : "Awaiting review";
  }
  const status = statusOf();
  return {
    versions,
    status,
    blocked: !!p && status !== "Reviewed",
    id: status === "Reviewed" ? e.id : undefined,
    balance: p?.balance,
  };
}
