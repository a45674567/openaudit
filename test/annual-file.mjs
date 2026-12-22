// Freeze a synthetic reviewed report to exercise subsequent ASA 720 work in the browser.
import { readFileSync, writeFileSync } from "node:fs";
import { restore, snapshot } from "../src/archive.ts";
import { event, uuid } from "../src/core.ts";
import { qualityTarget, workIds } from "../src/quality.ts";
import { readiness } from "../src/audit.ts";
import { makeFiling } from "../src/filing.ts";
import { assembly, filingFixture } from "./filing-fixture.ts";
const work = await restore(
  new File([readFileSync(process.argv[2])], "example.audit"),
);
const { plan, f } = await filingFixture();
const eng = work[0].eng;
const report = readiness(work).reporting.group[0].id;
const target = qualityTarget(eng);
const parent = work.findLast((e) => e.payload.kind === "quality");
const start =
  work.find(
    (e) => e.payload.kind === "quality" && e.payload.record.stage === "Plan",
  ) ?? event(eng, f.start.payload, target, [], "Pat");
const links = {
  plan: start.id,
  basis: workIds(work),
  report,
  date: "2026-09-10",
};
const review = event(
  eng,
  {
    kind: "quality",
    record: {
      ...f.reviewData,
      ...links,
      judgements: [
        {
          source: report,
          assessment: "Test of cash comparison and follow-up plan.",
        },
      ],
    },
  },
  target,
  [parent?.id ?? start.id],
  "Quinn",
);
const clearance = event(
  eng,
  { kind: "quality", record: { ...f.clearance, ...links } },
  target,
  [review.id],
  "Pat",
);
if (!parent) work.push(start);
work.push(review, clearance);
const checkpoint = event(
  eng,
  {
    kind: "checkpoint",
    basis: readiness(work).basis,
    summary: "Reviewed",
    report: "Test report",
    quality: "Cleared",
  },
  uuid(),
  [],
  "Pat",
);
work.push(checkpoint);
work.push(
  await makeFiling(work, "Pat", "2026-09-10", {
    ...plan,
    report,
    checkpoint: checkpoint.id,
    clearance: clearance.id,
  }),
);
work.push(await makeFiling(work, "Pat", "2026-09-14", assembly));
writeFileSync(process.argv[3], await snapshot(work));
