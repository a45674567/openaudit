import { readFileSync } from "node:fs";
import { parseFlows, type Closing } from "../src/closing.ts";
import { uuid } from "../src/core.ts";
export function assessment(paper: string): Closing {
  return {
    kind: "closing",
    periodEnd: "2026-06-30",
    approval: "2026-09-07",
    report: "2026-09-10",
    issue: "2026-09-15",
    through: "2026-09-10",
    horizon: "2027-09-30",
    basis: "Next annual report",
    opening: "2000000",
    drop: 1000,
    rise: 500,
    flows: parseFlows(
      readFileSync(
        new URL("../examples/forecast.csv", import.meta.url),
        "utf8",
      ),
    ),
    forecastPaper: paper,
    eventsPaper: paper,
    management: "Checked source",
    financing: "Reviewed loan agreement",
    stressReview: "Liquidity risk",
    conclusion: "Basis appropriate, material uncertainty",
    procedures: "Inspected minutes",
    representations: "Received",
    matters: [
      {
        id: uuid(),
        occurred: "2026-07-07",
        known: "2026-09-20",
        description: "Contract lost",
        treatment: "Disclose",
        action: "Evaluated impact",
        followUp: "Discussed with board",
        resolved: true,
      },
    ],
    eventConclusion: "Disclosed",
    implications: "Evaluate disclosure adequacy",
    ready: true,
  };
}
