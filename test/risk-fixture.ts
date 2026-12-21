import { event, uuid, type Event } from "../src/core.ts";
import type { Risk, Step } from "../src/risk.ts";
import type { Item } from "../src/audit.ts";
export function riskFixture(eng: string = uuid()) {
  const root = event(
    eng,
    { kind: "eng", name: "Example", period: "2026" },
    eng,
    [],
    "Alex",
  );
  const step: Step = {
    id: uuid(),
    assertion: "Occurrence",
    method: "Test of details",
    procedure: "Inspect dispatch notes",
    owner: "Alex",
    timing: "Year end",
  };
  const assessment: Risk = {
    kind: "risk",
    area: "Revenue",
    description: "Premature sales",
    fraud: true,
    assessment: "Significant",
    likelihood: "High",
    magnitude: "High",
    owner: "Alex",
    controls: "Match to warehouse",
    rationale: "Bonuses",
    steps: [step],
    assertions: ["Occurrence"],
    ready: true,
    retirement: "",
  };
  const risk = event(eng, assessment, uuid(), [], "Alex");
  const data: Item<"paper"> = {
    kind: "paper",
    title: "Sales",
    owner: "Alex",
    risk: assessment.description,
    assessment: assessment.assessment,
    assertion: step.assertion,
    standard: "ASA 330",
    procedure: step.procedure,
    result: "Agreed",
    conclusion: "Tested",
    adjustment: 0,
    corrected: false,
    ready: true,
    evidence: [],
    response: { risk: risk.target, revision: risk.id, step: step.id },
  };
  const paper = event(eng, data, uuid(), [], "Alex");
  const review = (e: Event, by = "Manager") =>
    event(
      eng,
      { kind: "review", revision: e.id, text: "Reviewed work performed" },
      e.target,
      [],
      by,
    );
  const threshold = event(
    eng,
    {
      kind: "threshold",
      basis: "Sales",
      benchmark: 100000,
      rate: 100,
      performance: 8000,
      rationale: "Test",
    },
    uuid(),
    [],
    "Alex",
  );
  const log = [
    root,
    threshold,
    review(threshold),
    risk,
    review(risk),
    paper,
    review(paper),
  ];
  return { eng, root, assessment, risk, data, paper, review, log, step };
}
