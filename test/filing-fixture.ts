import { qualityFixture } from "./quality-fixture.ts";
import { event, uuid } from "../src/core.ts";
import { readiness } from "../src/audit.ts";
import { makeFiling } from "../src/filing.ts";
import type { RecordData } from "../src/filing-schema.ts";
export const assembly = {
  stage: "Assembly",
  complete: true,
  preserved: true,
  index: "Checks completed",
  custody: "Reviewed archive",
  late: "",
} as const;
export async function filingFixture() {
  const f = await qualityFixture(),
    work = [...f.work, f.start, f.eqr, f.release];
  const assessment = event(
    f.eng,
    {
      kind: "checkpoint",
      basis: readiness(work).basis,
      summary: "Completed",
      report: "Reviewed",
      quality: "Cleared",
    },
    uuid(),
    [],
    "Pat",
  );
  const base = [...work, assessment];
  const plan: RecordData = {
    stage: "Report",
    days: 60,
    reference: "Training copy",
    corporations: true,
    report: f.report.id,
    checkpoint: assessment.id,
    clearance: f.release.id,
    groupDate: null,
    retainUntil: "2033-09-10",
    policy: "Seven years",
  };
  const start = await makeFiling(base, "Pat", "2026-09-10", plan);
  const open = [...base, start],
    seal = await makeFiling(open, "Pat", "2026-09-14", assembly);
  return {
    f,
    work,
    base,
    assessment,
    plan,
    start,
    open,
    seal,
    locked: [...open, seal],
  };
}
