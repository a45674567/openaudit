import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { event, uuid } from "../src/core.ts";
import { workIds, qualityTarget } from "../src/quality.ts";
import { checkQuality } from "../src/audit.ts";
import { fixture, qualityFixture, plan } from "./quality-fixture.ts";
import { reportData } from "./report-fixture.ts";
import {
  initialGovernance,
  newCommunication,
  governanceTarget,
  topics,
} from "../src/governance.ts";
import {
  newKam,
  newCandidate,
  kamSections,
  kamSourceIssue,
  type Candidate,
} from "../src/kam.ts";
import {
  reportSections,
  reportSchema,
  validateReport,
  mappedFigures,
  type Report,
} from "../src/reporting.ts";
import { draftFile } from "../src/report-print.ts";
import { readiness } from "../src/audit.ts";
import { restore, snapshot } from "../src/archive.ts";

function sample() {
  const source = {
    ...newCommunication(uuid()),
    recipient: "Board",
    subject: "Discussion",
    topics: [...topics],
    sent: "2026-06-12",
    record: "Meeting",
    copy: "G2",
  };
  const final = { ...source, id: uuid(), sent: "2026-09-05", subject: "Final" };
  const management = {
    ...final,
    id: uuid(),
    audience: "Management" as const,
    body: "Request for action",
    topics: [],
  };
  const g = {
    ...initialGovernance(),
    periodEnd: "2026-06-30",
    reportDate: "2026-09-10",
    ready: true,
    recipients: "Board",
    process: "Agreed",
    scope: "Scope",
    ethics: "Ethics",
    practices: "Practices",
    difficulties: "None",
    findings: "Findings",
    controls: "Reviewed",
    exchange: "Adequate" as const,
    evaluation: "OK",
    conclusion: "OK",
    communications: [source, final, management],
  };
  const c: Candidate = {
    ...newCandidate(uuid()),
    source: source.id,
    title: "Revenue <cut-off>",
    attention: "Private attention",
    outcome: "Describe in report",
    reasoning: "Private reason",
    disclosure: "Note 3",
    why: "Variable terms",
    how: "Tested dispatch",
  };
  const k = {
    ...newKam(),
    basis: "Voluntary reporting",
    risks: "Cut-off",
    judgements: "Provision",
    events: "Refinancing",
    candidates: [c],
    conclusion: "Private selection",
    notice: final.id,
    record: "Private meeting notes",
  };
  const p = {
    ...reportData(uuid(), uuid()),
    governanceRevision: uuid(),
    kam: k,
  };
  return { p, k, c, g, source, final, management };
}

test("ASA 701 records judgements, final determination and distinct matters", () => {
  const { p, k, c } = sample();
  reportSchema.parse(p);
  for (const patch of [
    { basis: "" },
    { risks: " " },
    { judgements: "" },
    { events: "" },
    { conclusion: "" },
    { notice: null },
    { record: "" },
    { candidates: [c, c] },
    { candidates: [c, { ...c, id: uuid() }] },
  ])
    assert.throws(() => reportSchema.parse({ ...p, kam: { ...k, ...patch } }));
  for (const patch of [
    { outcome: "Undecided" },
    { attention: "" },
    { source: null },
    { reasoning: "" },
    { disclosure: "" },
    { why: "" },
    { how: "" },
  ])
    assert.throws(() =>
      reportSchema.parse({
        ...p,
        kam: { ...k, candidates: [{ ...c, ...patch }] },
      }),
    );
  reportSchema.parse({ ...p, ready: false, kam: newKam() });
});

test("Only governance recipients on the exact revision, in chronological order", () => {
  const { p, k, g, c, management, source } = sample();
  assert.equal(kamSourceIssue(p, g), "");
  for (const id of [management.id, uuid()]) {
    assert.ok(kamSourceIssue({ ...p, kam: { ...k, notice: id } }, g));
    assert.ok(
      kamSourceIssue(
        { ...p, kam: { ...k, candidates: [{ ...c, source: id }] } },
        g,
      ),
    );
  }
  assert.ok(kamSourceIssue({ ...p, reportDate: source.sent }, g));
  assert.ok(
    kamSourceIssue(
      {
        ...p,
        kam: {
          ...k,
          candidates: [{ ...c, source: k.notice }],
          notice: source.id,
        },
      },
      g,
    ),
  );
  assert.ok(kamSourceIssue(p, { ...g, listed: true }));
  assert.ok(
    kamSourceIssue({ ...p, kam: { ...k, mandate: "Listed entity" } }, g),
  );
  assert.equal(
    kamSourceIssue(
      { ...p, kam: { ...k, mandate: "Listed entity" } },
      { ...g, listed: true },
    ),
    "",
  );
});

test("Exclusions require a basis and never appear in the public draft", () => {
  const { p, k, c } = sample();
  const excluded = {
    ...c,
    title: "Private omission",
    id: uuid(),
    outcome: "Exceptional omission",
    restriction: "Adverse consequences",
  };
  for (const edit of [
    { publicStatus: "Disclosed" },
    { publicStatus: "Unknown" },
    { publicStatus: "Not disclosed", restriction: "" },
    { outcome: "Disclosure prohibited", restriction: "" },
  ])
    assert.throws(() =>
      reportSchema.parse({
        ...p,
        kam: { ...k, candidates: [{ ...excluded, ...edit }] },
      }),
    );
  const candidates = [
    { ...excluded, publicStatus: "Not disclosed" },
    { ...excluded, id: uuid(), outcome: "Disclosure prohibited" },
    { ...excluded, id: uuid(), outcome: "Significant attention only" },
  ];
  const r = reportSchema.parse({ ...p, kam: { ...k, candidates } });
  const body = kamSections(r).flat().join(" ");
  assert.match(body, /no key audit matters/);
  assert.doesNotMatch(body, /Private|Adverse consequences|Note 3|dispatch/);
});

test("Modified opinion and material uncertainty appear by reference, including when no other matters remain", () => {
  const { p, k } = sample();
  for (const opinion of ["Qualified", "Adverse"] as const) {
    const r: Report = {
      ...p,
      opinion,
      matter: "Material misstatement",
      pervasive: opinion === "Adverse",
      uncertainty: "Adequate",
      uncertaintyNote: "Note 4",
      kam: { ...k, candidates: [] },
    };
    const sections = reportSections(reportSchema.parse(r), "Company");
    const body = sections.find(([h]) => h === "Key Audit Matters")![1];
    assert.ok(body.includes("Basis for " + opinion + " Opinion"));
    assert.match(body, /Material Uncertainty Related to Going Concern/);
    assert.match(body, /no other key audit matters/);
    assert.doesNotMatch(body, /Note 4/);
  }
});
test("Disclaimer suppresses KAM unless law or regulation requires the section", () => {
  const { p, k } = sample();
  const r = reportSchema.parse({
    ...p,
    opinion: "Disclaimer",
    matter: "Evidence limitation",
    pervasive: true,
  });
  assert.deepEqual(kamSections(r), []);
  assert.doesNotMatch(
    reportSections(r, "Entity").flat().join(" "),
    /key audit matters|dispatch/i,
  );
  const required = reportSchema.parse({
    ...r,
    kam: { ...k, mandate: "Law or regulation", basis: "Statutory mandate" },
  });
  assert.match(kamSections(required)[0][1], /Basis for Disclaimer of Opinion/);
});
test("Printable report escapes headings and keeps internal explanations private", async () => {
  const { p, k, c } = sample();
  const { src } = await fixture();
  const r = reportSchema.parse({
    ...p,
    kam: {
      ...k,
      candidates: [
        { ...c, noDisclosure: true, disclosure: "Private explanation" },
      ],
    },
  });
  const html = new TextDecoder().decode(
    draftFile(r, mappedFigures(r, src), "Entity", uuid(), "Reviewed"),
  );
  assert.match(html, /<h2>Key Audit Matters<\/h2>/);
  assert.match(html, /<h3>Revenue &lt;cut-off&gt;<\/h3>/);
  assert.match(html, /Tested dispatch/);
  assert.doesNotMatch(html, /Private|Related disclosures/);
});

test("Reviewed selection round-trips, rejects substituted sources and resists version downgrade", async () => {
  const { eng, log, p, paper, report, review } = await fixture();
  const { g, k, management } = sample();
  const gov = event(
    eng,
    { ...g, paper: paper.id },
    governanceTarget(eng),
    [],
    "Alex",
  );
  const linked = event(
    eng,
    { ...p, governanceRevision: gov.id, kam: k },
    report.target,
    [],
    "Alex",
  );
  const work = [...log, gov, review(gov), linked, review(linked)];
  assert.throws(
    () =>
      validateReport(
        {
          ...linked,
          payload: {
            ...p,
            governanceRevision: gov.id,
            kam: { ...k, notice: management.id },
          },
        },
        new Map(work.map((e) => [e.id, e])),
      ),
    /governance communication/,
  );
  const raw = await snapshot(work);
  const restored = await restore(new File([raw], "review.audit"));
  assert.equal(readiness(restored).reporting.status, "Reviewed");
  const changed = event(eng, gov.payload, gov.target, [gov.id], "Alex");
  assert.equal(
    readiness([...restored, changed, review(changed)]).reporting.status,
    "Reassess",
  );
  const zip = await JSZip.loadAsync(raw);
  const m = JSON.parse(await zip.file("manifest.json")!.async("text"));
  assert.equal(m.version, "1.18");
  zip.file("manifest.json", JSON.stringify({ ...m, version: "1.17" }));
  await assert.rejects(
    restore(
      new File([await zip.generateAsync({ type: "uint8array" })], "old.audit"),
    ),
    /1.18/,
  );
});

test("Quality reviewers can evaluate the reviewed ASA 701 report revision", async () => {
  const { eng, log, p, paper, report, review } = await fixture();
  const { g, k } = sample();
  const gov = event(
    eng,
    { ...g, paper: paper.id },
    governanceTarget(eng),
    [],
    "Alex",
  );
  const linked = event(
    eng,
    { ...p, governanceRevision: gov.id, kam: k },
    report.target,
    [],
    "Alex",
  );
  const work = [...log, gov, review(gov), linked, review(linked)];
  const start = event(
    eng,
    { kind: "quality", record: plan },
    qualityTarget(eng),
    [],
    "Pat",
  );
  const { reviewData } = await qualityFixture();
  const record = {
    ...reviewData,
    plan: start.id,
    basis: workIds(work),
    report: linked.id,
    judgements: [
      {
        source: linked.id,
        assessment: "Checked omitted matters and proposed descriptions.",
      },
    ],
  };
  const eqr = event(
    eng,
    { kind: "quality", record },
    start.target,
    [start.id],
    "Quinn",
  );
  const byId = new Map([...work, start].map((e) => [e.id, e]));
  checkQuality(eqr, byId);
  const other = event(
    eng,
    {
      kind: "quality",
      record: { ...record, outcome: "In progress", report: null },
    },
    start.target,
    [start.id],
    "Quinn",
  );
  assert.throws(() => checkQuality(other, byId), /active reviewed judgement/);
});
