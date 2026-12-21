import { z } from "zod";
import type { Event } from "./core.ts";
import type { Item } from "./audit.ts";

export const assertions = [
  "Occurrence",
  "Existence",
  "Completeness",
  "Accuracy",
  "Cut-off",
  "Classification",
  "Presentation",
  "Rights and obligations",
  "Valuation and allocation",
  "Overall response",
] as const;
export const methods = [
  "Test of controls",
  "Test of details",
  "Substantive analytical procedure",
  "Overall response",
] as const;
export const ratings = ["Low", "Moderate", "High", "Significant"] as const;
const assertion = z.enum(assertions);
const text = z.string().trim().max(10000);
const name = z.string().trim().max(240);
export const riskSchema = z
  .object({
    kind: z.literal("risk"),
    area: name.min(1),
    description: text,
    owner: name,
    assessment: z.enum(ratings),
    likelihood: z.enum(["Low", "Moderate", "High"]),
    magnitude: z.enum(["Low", "Moderate", "High"]),
    fraud: z.boolean(),
    rationale: text,
    controls: text,
    assertions: z.array(assertion).max(assertions.length),
    steps: z
      .array(
        z.object({
          id: z.uuid(),
          assertion,
          method: z.enum(methods),
          procedure: text,
          owner: name,
          timing: name,
        }),
      )
      .max(100),
    ready: z.boolean(),
    retirement: text,
  })
  .refine(
    (p) =>
      new Set(p.assertions).size === p.assertions.length &&
      new Set(p.steps.map((s) => s.id)).size === p.steps.length &&
      p.steps.every((s) => p.assertions.includes(s.assertion)) &&
      (!p.assertions.includes("Overall response") || p.assertions.length === 1),
    "Use unique assertions and procedures. Record financial report risks separately.",
  )
  .refine(
    (p) =>
      p.retirement
        ? p.ready
        : !p.ready ||
          (!!p.description &&
            !!p.owner &&
            !!p.rationale &&
            !!p.controls &&
            p.assertions.length > 0 &&
            p.assertions.every((a) => p.steps.some((s) => s.assertion === a)) &&
            p.steps.every(
              (s) =>
                s.procedure &&
                s.owner &&
                s.timing &&
                (s.assertion === "Overall response") ===
                  (s.method === "Overall response"),
            )),
    "Complete the assessment and plan an assigned procedure for every assertion.",
  );
export type Risk = z.infer<typeof riskSchema>;
export type Step = Risk["steps"][number];
export const responseSchema = z.object({
  risk: z.uuid(),
  revision: z.uuid(),
  step: z.uuid(),
});
export type ResponseLink = z.infer<typeof responseSchema>;
export type PaperStart = { target: string; response?: ResponseLink };
export function matchesRisk(p: Item<"paper">, risk?: Event) {
  const ref = p.response;
  if (!ref) return true;
  if (
    !risk ||
    risk.target !== ref.risk ||
    risk.id !== ref.revision ||
    risk.payload.kind !== "risk"
  )
    return false;
  const r = risk.payload;
  const step = r.steps.find((s) => s.id === ref.step);
  return (
    !!step &&
    r.ready &&
    !r.retirement &&
    p.assertion === step.assertion &&
    p.procedure === step.procedure &&
    p.risk === r.description &&
    p.assessment === r.assessment
  );
}

export function programme(
  groups: Event[][],
  papers: Event[][],
  invalid: Set<string>,
  approved: Set<string>,
) {
  const links = new Map<string, Event[]>();
  for (const paper of papers.flat()) {
    const p = paper.payload;
    if (p.kind !== "paper" || !p.response) continue;
    const key = p.response.risk + p.response.step;
    if (!links.has(key)) links.set(key, []);
    links.get(key)!.push(paper);
  }
  return groups
    .filter((g) => g[0].payload.kind === "risk")
    .flatMap((g) =>
      g.map((e) => {
        const risk = e.payload as Risk;
        const conflict = g.length > 1;
        const status = conflict
          ? "Conflict"
          : !risk.ready
            ? "Draft"
            : !approved.has(e.id)
              ? "Awaiting review"
              : risk.retirement
                ? "Retired"
                : "Reviewed";
        const steps = risk.steps.map((step) => {
          const linked = links.get(e.target + step.id) ?? [];
          const response = { risk: e.target, revision: e.id, step: step.id };
          const stage = conflict
            ? "Conflict"
            : risk.retirement
              ? "Retired"
              : !risk.ready
                ? "Planning"
                : !linked.length
                  ? "Not started"
                  : linked.some((p) => invalid.has(p.target))
                    ? "Reassess"
                    : linked.some(
                          (p) => p.payload.kind === "paper" && !p.payload.ready,
                        )
                      ? "In progress"
                      : linked.some((p) => !approved.has(p.id))
                        ? "Awaiting review"
                        : "Reviewed";
          return { step, response, linked, stage };
        });
        const gaps = risk.assertions.filter(
          (a) => !steps.some((s) => s.step.assertion === a),
        );
        const done = steps.filter((s) => s.stage === "Reviewed").length;
        return {
          e,
          risk,
          status,
          steps,
          gaps,
          done,
          complete:
            status === "Retired" ||
            (status === "Reviewed" &&
              done === steps.length &&
              gaps.length === 0),
        };
      }),
    );
}
