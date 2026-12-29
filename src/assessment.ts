import type { Services, Procedures } from "./procedures.ts";
import type { Governance } from "./governance.ts";
import type { Claims } from "./claims.ts";
import type { Laws } from "./laws.ts";
import type { Event } from "./core.ts";
export function assessmentState<
  K extends "claims" | "laws" | "governance" | "services" | "procedures",
>(
  kind: K,
  groups: Event[][],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
  letter?: string,
) {
  const versions = groups.find((g) => g[0].payload.kind === kind) ?? [];
  const e = versions[0],
    p = e?.payload as
      | {
          claims: Claims;
          laws: Laws;
          governance: Governance;
          services: Services;
          procedures: Procedures;
        }[K]
      | undefined;
  function statusOf() {
    if (!p) return "Not started";
    if (versions.length !== 1) return "Conflict";
    if (!p.ready) return "Draft";
    if (
      (p.kind === "claims" || p.kind === "laws") &&
      p.contracts?.some((f) => {
        if (f.kind !== "risk" && f.kind !== "paper") return false;
        const source = byId.get(f.link ?? "");
        const current = source && heads.get(source.target);
        return (
          !source ||
          current?.length !== 1 ||
          current[0].id !== source.id ||
          invalid.has(source.target)
        );
      })
    )
      return "Reassess";
    const w = byId.get(p.paper ?? ""),
      active = w && heads.get(w.target);
    if (
      !w ||
      active?.length !== 1 ||
      active[0].id !== w.id ||
      invalid.has(w.target) ||
      ("letter" in p && p.letter && p.letter !== letter)
    )
      return "Reassess";
    if (!approved.has(w.id)) return "Pending source review";
    return approved.has(e.id) ? "Reviewed" : "Awaiting review";
  }
  const status = statusOf();
  return {
    versions,
    status,
    blocked: !!p && status !== "Reviewed",
    id: status === "Reviewed" ? e.id : undefined,
    record: versions.length === 1 ? p : undefined,
  };
}
