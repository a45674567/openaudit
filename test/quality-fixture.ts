import { event, uuid } from "../src/core.ts";
import { hash, encode } from "../src/bytes.ts";
import { reportTarget, type Sources } from "../src/reporting.ts";
import { reportData } from "./report-fixture.ts";
import { riskFixture } from "./risk-fixture.ts";
import {
  type Plan,
  type Review,
  type Clearance,
  workIds,
  qualityTarget,
} from "../src/quality.ts";
export async function fixture() {
  const { eng, log, review, root, paper } = riskFixture();
  const bytes = new TextEncoder().encode("ledger");
  const ledger = event(
    eng,
    {
      kind: "ledger",
      source: "ledger.csv",
      sourceHash: "1".repeat(64),
      hash: await hash(bytes),
      data: encode(bytes),
      accepted: 2,
      rejected: 0,
      imbalances: 0,
      flagged: 0,
      debit: "1.00",
      credit: "1.00",
      engine: "test",
    },
    uuid(),
    [],
    "Alex",
  );
  const trial = [
    { account: "A", opening: "0", closing: "100" },
    { account: "B", opening: "0", closing: "-100" },
  ];
  const balance = event(
    eng,
    {
      kind: "balance",
      source: "test.csv",
      sourceHash: "2".repeat(64),
      ledgerHash: await hash(bytes),
      trial,
      movements: [
        { account: "A", debit: "100", credit: "0" },
        { account: "B", debit: "0", credit: "100" },
      ],
      investigation: "",
      conclusion: "Agreed",
    },
    ledger.id,
    [],
    "Alex",
  );
  const src: Sources = {
    trial,
    lead: {
      kind: "lead",
      ledger: ledger.id,
      balance: balance.id,
      threshold: "1",
      source: "Prior",
      lines: [
        { account: "A", caption: "Cash", prior: "100" },
        { account: "B", caption: "Equity", prior: "-100" },
      ],
      notes: [],
      conclusion: "Agreed",
      ready: true,
      retirement: "",
    },
  };
  const lead = event(eng, src.lead, ledger.target, [], "Alex");
  const p = reportData(lead.id, balance.id);
  const report = event(eng, p, reportTarget(eng), [], "Alex");
  return {
    eng,
    review,
    root,
    log: [...log, ledger, balance, review(balance), lead, review(lead)],
    lead,
    p,
    src,
    report,
    paper,
  };
}
export const plan: Plan = {
  stage: "Plan",
  date: "2026-01-12",
  required: true,
  scope: "Firm policy for significant judgements",
  ethics: "Considered relationships and threats",
  acceptance: "Continuance approved",
  resources: "Sufficient time and expertise",
  supervision: "Partner review of planning and completion",
  monitoring: "No further findings",
  consultation: "Escalate disagreements to the technical partner",
  reviewer: "Quinn",
  appointment: "Appointed by the quality lead",
  eligibility: "Independent with sufficient time and expertise",
  formerPartner: false,
  servedUntil: null,
  years: 2,
  change: "",
};
export async function qualityFixture() {
  const { eng, log, paper, report, review } = await fixture();
  const work = [...log, report, review(report)],
    target = qualityTarget(eng);
  const start = event(
    eng,
    { kind: "quality", record: plan },
    target,
    [],
    "Pat",
  );
  const reviewData: Review = {
    stage: "Review",
    date: "2026-09-09",
    plan: start.id,
    basis: workIds(work),
    report: report.id,
    outcome: "Complete",
    eligibility: "Ongoing independence confirmed",
    monitoring: "Reviewed deficiencies",
    discussions: "Discussed cut-off",
    judgements: [
      {
        source: paper.id,
        assessment: "Dispatch testing supports revenue recognition.",
      },
    ],
    independence: "Checked safeguards",
    consultation: "Reviewed consultation outcome",
    involvement: "Partner attended planning and reviewed risk responses",
    statements: "Checked disclosures and proposed wording",
    assistance: "None",
    concerns: "",
    resolution: "",
    conclusion: "All procedures complete",
    notification: "Advised Pat on 9 September",
  };
  const eqr = event(
    eng,
    { kind: "quality", record: reviewData },
    target,
    [start.id],
    "Quinn",
  );
  const clearance: Clearance = {
    stage: "Clearance",
    date: "2026-09-10",
    plan: start.id,
    basis: workIds(work),
    report: report.id,
    ethics: "Confirmed independence",
    differences: "All resolved",
    evidence: "Agreed evidence to conclusions",
    involvement: "Directed audit and reviewed significant matters",
    conclusion: "Approve training copy",
  };
  const release = event(
    eng,
    { kind: "quality", record: clearance },
    target,
    [eqr.id],
    "Pat",
  );
  return {
    eng,
    work,
    start,
    reviewData,
    eqr,
    clearance,
    release,
    target,
    report,
    paper,
  };
}
