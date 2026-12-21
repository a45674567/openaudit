import { estimateData } from "./estimate-fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { event, uuid, type Event } from "../src/core.ts";
import { hash, encode } from "../src/bytes.ts";
import { readiness } from "../src/audit.ts";
import { snapshot, restore } from "../src/archive.ts";
import {
  mappedFigures,
  reportSchema,
  reportTarget,
  reportSections,
  opinionGuide,
  sourceIssue,
  statements,
  type Sources,
  type Report,
} from "../src/reporting.ts";
import { draftFile } from "../src/report-print.ts";
import { reportData } from "./report-fixture.ts";
import { riskFixture } from "./risk-fixture.ts";
import { assessment } from "./closing-fixture.ts";
import { closingTarget } from "../src/closing.ts";

async function fixture() {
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
async function copy(log: Event[]) {
  return restore(new File([await snapshot(log)], "draft.audit"));
}
test("pre-closing credit signs, reordered mapping, owner movements, OCI and exact journal treatment", async () => {
  const { p, src } = await fixture();
  assert.deepEqual(
    mappedFigures(p, src).map((v) => [v.caption, v.current]),
    [
      ["Equity", 100n],
      ["Cash", 100n],
    ],
  );
  const extra: Report["mapping"] = [
    { caption: "Sales", section: "Revenue" },
    { caption: "Fees", section: "Expenses" },
    { caption: "OCI", section: "Other comprehensive income" },
    { caption: "Payables", section: "Current liabilities" },
  ];
  for (const [i, v] of extra.entries()) {
    src.trial.push({
      account: v.caption,
      opening: "0",
      closing: ["-70", "30", "-10", "-40"][i],
    });
    src.lead.lines.push({ account: v.caption, caption: v.caption, prior: "0" });
  }
  src.trial[0].closing = "190";
  p.mapping.push(...extra);
  const item = {
    id: uuid(),
    paper: null,
    description: "Omitted bank fee",
    category: "Factual" as const,
    treatment: "Corrected" as const,
    amount: "5",
    basis: "test",
    response: "Posted",
    posting: "Journal" as const,
    balance: p.balance,
    lines: [
      { account: "A", cents: "-5" },
      { account: "Fees", cents: "5" },
    ],
  };
  src.register = {
    kind: "register",
    ready: true,
    threshold: uuid(),
    items: [
      item,
      { ...item, id: uuid(), treatment: "Uncorrected" },
      { ...item, id: uuid(), posting: "Already reflected", lines: [] },
      { ...item, id: uuid(), balance: uuid() },
    ],
    communication: "Reviewed",
    qualitative: "None",
    conclusion: "Agreed",
  };
  p.current.operating = "85";
  const figures = mappedFigures(p, src);
  assert.equal(figures[1].change, -5n);
  const r = statements(p, figures);
  assert.deepEqual(
    r.checks.map((v) => [v.current, v.prior]),
    [
      [0n, 0n],
      [0n, 0n],
      [0n, 0n],
    ],
  );
  const total = (name: string) =>
    r.lines.find((v) => v.label === name)?.current;
  assert.equal(total("Profit or loss"), 35n);
  assert.equal(total("Total comprehensive income"), 45n);
  assert.equal(total("Total equity"), 145n);
  assert.equal(total("Closing cash"), 185n);
  assert.equal(total("Total liabilities and equity"), 185n);
  p.current.owners = "1";
  assert.match(sourceIssue(p, src), /equity/);
  p.current.owners = "0";
  p.prior.operating = "1";
  assert.match(sourceIssue(p, src), /Cash flows/);
});
test("large values keep cent precision and incomplete amounts cannot create a submitted draft", async () => {
  const { p, src } = await fixture();
  const n = "9".repeat(38);
  src.trial[0].closing = n;
  src.trial[1].closing = "-" + n;
  p.current.owners = p.current.financing = String(BigInt(n) - 100n);
  assert.equal(sourceIssue(p, src), "");
  p.current.financing = String(BigInt(n) - 101n);
  assert.match(sourceIssue(p, src), /Cash/);
  p.current.financing = null;
  assert.equal(statements(p, mappedFigures(p, src)).complete, false);
  assert.equal(reportSchema.safeParse(p).success, false);
  assert.equal(reportSchema.safeParse({ ...p, ready: false }).success, true);
});
test("ASA 705 opinion decisions and distinct basis, uncertainty and ASA 706 sections", async () => {
  const { p, src, paper } = await fixture();
  const cases: [Report["matter"], boolean, Report["opinion"]][] = [
    ["No material issue", false, "Unmodified"],
    ["Material misstatement", false, "Qualified"],
    ["Material misstatement", true, "Adverse"],
    ["Evidence limitation", false, "Qualified"],
    ["Evidence limitation", true, "Disclaimer"],
    ["Multiple uncertainties", false, "Disclaimer"],
  ];
  for (const [matter, pervasive, opinion] of cases) {
    const v = { ...p, matter, pervasive, opinion };
    assert.equal(opinionGuide(v), opinion);
    const parts = reportSections(reportSchema.parse(v), "Client");
    assert.equal(parts[1][0], "Basis for " + parts[0][0]);
    if (opinion === "Qualified")
      assert.equal(
        parts[0][1].includes("possible effects"),
        matter === "Evidence limitation",
      );
    if (opinion === "Disclaimer") assert.match(parts[0][1], /do not express/);
    if (opinion === "Adverse") assert.match(parts[0][1], /does not present/);
  }
  src.closing = assessment(paper.id);
  assert.match(sourceIssue(p, src), /material uncertainty/);
  const adequate: Report = {
    ...p,
    uncertainty: "Adequate",
    uncertaintyNote: "Note 3",
    emphasis: "Data migration",
    emphasisRef: "Note 10",
    other: "Predecessor auditor",
    eligibility: "Reviewed",
  };
  assert.match(sourceIssue(adequate, src), /forecast difference/);
  adequate.cashExplanation = "Different start dates reconciled";
  assert.equal(sourceIssue(adequate, src), "");
  assert.deepEqual(
    reportSections(adequate, "Client")
      .slice(2, 5)
      .map(([title]) => title),
    [
      "Material Uncertainty Related to Going Concern",
      "Emphasis of Matter",
      "Other Matter",
    ],
  );
  assert.match(
    sourceIssue({ ...adequate, uncertainty: "Inadequate" }, src),
    /misstatement/,
  );
  assert.match(
    sourceIssue({ ...adequate, reportDate: "2026-09-11" }, src),
    /Align/,
  );
  assert.match(
    sourceIssue(p, {
      ...src,
      closing: { ...src.closing, conclusion: "Basis inappropriate" },
    }),
    /adverse/,
  );
  for (const patch of [
    { pervasive: true },
    { opinion: "Adverse" },
    { reportDate: "2026-01-01" },
    { checks: p.checks.slice(1) },
    { checks: p.checks.map((c) => ({ ...c, reference: "" })) },
    { emphasis: "Unlinked" },
    { other: "Unassessed" },
    { governance: "" },
    { mapping: [...p.mapping, p.mapping[0]] },
  ]) {
    assert.equal(reportSchema.safeParse({ ...p, ...patch }).success, false);
  }
});
test("printable report escapes entity and caption text and omits internal judgements", async () => {
  const { p, src, report } = await fixture();
  const figures = mappedFigures(p, src);
  figures[0].caption = "<img src=x>";
  const out = new TextDecoder().decode(
    draftFile(
      { ...p, rationale: "internal only" },
      figures,
      "<script>",
      "id",
      "Reviewed",
    ),
  );
  assert.match(out, /&lt;script&gt;/);
  assert.match(out, /&lt;img src=x&gt;/);
  assert.doesNotMatch(out, /<script>|<img|internal only/);
  for (const status of ["Reassess", "Draft", "Conflict"])
    assert.throws(() => draftFile(p, figures, "Client", report.id, status));
});
test("review and competing reporting drafts respect source revisions, including later finalisation", async () => {
  const { eng, log, p, lead, report, review, paper } = await fixture();
  const status = (events: Event[]) => readiness(events).reporting.status;
  const first = [...log, report],
    signed = [...first, review(report)];
  assert.equal(status(first), "Awaiting review");
  assert.deepEqual(readiness(await copy(signed)).issues, []);
  assert.equal(status(signed), "Reviewed");
  const change = event(eng, lead.payload, lead.target, [lead.id], "Alex");
  assert.equal(status([...signed, change, review(change)]), "Reassess");
  const finalisation = event(
    eng,
    assessment(paper.id),
    closingTarget(eng),
    [],
    "Alex",
  );
  assert.equal(
    status([...signed, finalisation, review(finalisation)]),
    "Reassess",
  );
  const other = event(eng, { ...p, ready: false }, report.target, [], "Sam");
  assert.equal(status([...signed, other]), "Conflict");
  const merged = event(eng, p, report.target, [report.id, other.id], "Sam");
  const resolved = [...signed, other, merged];
  assert.equal(status(await copy(resolved)), "Awaiting review");
  assert.equal(status(await copy([...resolved, review(merged)])), "Reviewed");
});
test("portable validator rejects mismatched reports, missing sources, altered amounts, invalid approvals and downgrades", async () => {
  const { log, report, p, review } = await fixture();
  await assert.rejects(
    copy([...log, { ...report, target: uuid() }]),
    /reporting target/,
  );
  for (const patch of [
    { balance: uuid() },
    { lead: uuid() },
    { register: uuid() },
    { closing: uuid() },
    { mapping: p.mapping.slice(1) },
    { current: { ...p.current, exchange: "1" } },
  ])
    await assert.rejects(
      copy([...log, { ...report, payload: { ...p, ...patch } }]),
    );
  await assert.rejects(
    copy([...log, report, review(report, "Alex")]),
    /report review/,
  );
  await assert.rejects(
    copy([
      ...log,
      { ...report, payload: { ...p, ready: false } },
      review(report),
    ]),
    /report review/,
  );
  const zip = await JSZip.loadAsync(await snapshot([...log, report]));
  const m = JSON.parse(await zip.file("manifest.json")!.async("string"));
  zip.file("manifest.json", JSON.stringify({ ...m, version: "1.7" }));
  await assert.rejects(
    restore(
      new File(
        [await zip.generateAsync({ type: "uint8array" })],
        "invalid.audit",
      ),
    ),
    /requires format 1.8/,
  );
});

test("a report pins the complete reviewed estimate set including retired estimates", async () => {
  const { eng, log, report, p, review, paper } = await fixture();
  const base = [...log, report, review(report)];
  const data = estimateData(paper.id);
  const estimate = event(eng, data, uuid(), [], "Alex");
  const current = [...base, estimate, review(estimate)];
  const status = (events: Event[]) => readiness(events).reporting.status;
  assert.equal(status(current), "Reassess");
  const linked = event(
    eng,
    { ...p, estimates: [estimate.id] },
    report.target,
    [report.id],
    "Alex",
  );
  const reviewed = await copy([...current, linked, review(linked)]);
  assert.equal(status(reviewed), "Reviewed");
  const retired = event(
    eng,
    { ...data, paper: null, retirement: "Duplicate" },
    estimate.target,
    [estimate.id],
    "Alex",
  );
  assert.equal(status([...reviewed, retired, review(retired)]), "Reassess");
  assert.equal(
    status([...reviewed, event(eng, data, uuid(), [], "Alex")]),
    "Reassess",
  );
  for (const ids of [[paper.id], [estimate.id, estimate.id], [uuid()]])
    await assert.rejects(
      copy([...current, { ...linked, payload: { ...p, estimates: ids } }]),
    );
});
