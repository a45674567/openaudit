import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { restore, snapshot } from "../src/archive.ts";
import { event } from "../src/core.ts";
import { designDraft, templateFile } from "../src/designer.ts";
import { financialSources } from "../src/financial.ts";

const dir = process.argv[2];
const log = await restore(
  new File([readFileSync(join(dir, "Inventory.audit"))], "case.audit"),
);
const source = financialSources(log)[0],
  eng = log[0].eng;
const prepare = (draft: ReturnType<typeof designDraft>) => {
  const v = event(eng, draft.payload, draft.target, draft.parents, "Preparer");
  v.extensions = draft.extensions;
  const submitted = event(
    eng,
    {
      ...draft.payload,
      ready: true,
      owner: "Preparer",
      risk: "Inventory valuation",
      assertion: "Valuation",
      standard: "ASA 330",
      result: "Agreed the write-down to the register.",
      conclusion: "Reconciled.",
      procedure: draft.payload.procedure + "\nRetain the July dispatch check.",
    },
    v.target,
    [v.id],
    "Preparer",
  );
  submitted.extensions = draft.extensions;
  const review = event(
    eng,
    {
      kind: "review",
      revision: submitted.id,
      text: "Reperformed the movement and inspected the synthetic journal.",
    },
    submitted.target,
    [],
    "Reviewer",
  );
  log.push(v, submitted, review);
  return submitted;
};
const design = {
  title: "Inventory movement",
  local: "Inspect consignment stock.",
  condition: "Always" as const,
  body: "{caption} · AUD {current}, prior AUD {prior}.",
  caption: "Inventory",
  version: 1,
};
const first = prepare(designDraft(log, design, source.basis.join("/")));
writeFileSync(join(dir, "Reviewed.audit"), await snapshot(log, true));
// Simulate an author issuing a second reviewed template in a separate copy.
const second = prepare(
  designDraft(
    log,
    {
      ...design,
      body: "Reconcile {caption} · AUD {current} less AUD {prior} = AUD {movement}.",
      condition: "Movement",
    },
    source.basis.join("/"),
    first,
    "Add movement analysis.",
  ),
);
writeFileSync(
  join(dir, "Edition-2.json"),
  JSON.stringify(templateFile(log, second), null, 2),
);
