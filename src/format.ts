import { z } from "zod";
import type { Event } from "./core.ts";
export const manifest = z.object({
  version: z.enum([
    "0.1",
    "0.2",
    "1.0",
    "1.1",
    "1.2",
    "1.3",
    "1.4",
    "1.5",
    "1.6",
    "1.7",
    "1.8",
    "1.9",
    "1.10",
    "1.11",
    "1.12",
    "1.13",
    "1.14",
    "1.15",
    "1.16",
    "1.17",
    "1.18",
    "1.19",
    "1.20",
    "1.21",
    "2.0",
  ]),
  engagement: z.uuid(),
  files: z.record(z.string().min(1), z.string().regex(/^[0-9a-f]{64}$/)),
});
const group: Record<Event["payload"]["kind"], string> = {
  eng: "engagement.json",
  plan: "planning/strategy.json",
  risk: "planning/risks.json",
  threshold: "planning/materiality.json",
  row: "financials/transactions.json",
  batch: "financials/imports.json",
  ledger: "financials/ledgers.json",
  letter: "confirmations/requests.json",
  confirmation: "confirmations/outcomes.json",
  quality: "reviews/quality.json",
  filing: "archive/filing.json",
  services: "planning/services.json",
  procedures: "workpapers/analytical-procedures.json",
  governance: "reporting/governance.json",
  claims: "workpapers/claims.json",
  laws: "planning/laws.json",
  representations: "reporting/representations.json",
  related: "planning/related-parties.json",
  group: "group/audit.json",
  estimate: "workpapers/estimates.json",
  report: "reporting/drafts.json",
  closing: "reporting/finalisation.json",
  register: "financials/misstatements.json",
  lead: "financials/lead-schedules.json",
  balance: "financials/trial-balances.json",
  doc: "evidence/index.json",
  decision: "evidence/decisions.json",
  paper: "workpapers/index.json",
  review: "reviews/approvals.json",
  note: "reviews/comments.json",
  resolution: "reviews/resolutions.json",
  sample: "sampling/index.json",
  evaluation: "sampling/evaluations.json",
  checkpoint: "reporting/assessments.json",
};
export const indexNames = new Set(Object.values(group));
export function indexes(events: Event[]) {
  const result = new Map<string, string[]>();
  for (const e of events) {
    const path = group[e.payload.kind];
    if (!result.has(path)) result.set(path, []);
    result.get(path)!.push(e.id);
  }
  return result;
}
export function checkRevisions(events: Event[]) {
  // Count the incoming edges so even long revision histories need no recursion.
  const counts = new Map<string, number>(),
    children = new Map<string, string[]>(),
    roots: string[] = [];
  const targetKinds = new Map<string, string>();
  for (const e of events) {
    const k = e.payload.kind;
    if (
      [
        "eng",
        "row",
        "doc",
        "paper",
        "risk",
        "threshold",
        "balance",
        "lead",
        "register",
        "closing",
        "report",
        "quality",
        "estimate",
        "group",
        "related",
        "representations",
        "laws",
        "claims",
        "services",
        "procedures",
        "governance",
        "confirmation",
        "evaluation",
      ].includes(k)
    ) {
      const previous = targetKinds.get(e.target);
      if (previous && previous !== k) throw Error("Conflicting target types");
      targetKinds.set(e.target, k);
    }
    if (!e.parents.length) roots.push(e.id);
    if (new Set(e.parents).size !== e.parents.length)
      throw Error("Duplicate parent");
    counts.set(e.id, e.parents.length);
    for (const id of e.parents) {
      if (!children.has(id)) children.set(id, []);
      children.get(id)!.push(e.id);
    }
  }
  for (const id of roots) {
    for (const child of children.get(id) || []) {
      const n = counts.get(child)! - 1;
      if (!n) roots.push(child);
      counts.set(child, n);
    }
  }
  if (roots.length !== events.length) throw Error("Cyclic or missing revision");
}
