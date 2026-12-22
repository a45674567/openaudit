import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { event, eventSchema, uuid } from "../src/core.ts";
import { fixture } from "./quality-fixture.ts";
import { caseFixture } from "./confirmation-fixture.ts";
import { readiness } from "../src/audit.ts";
import { restore, snapshot } from "../src/archive.ts";
import {
  reportSchema,
  reportSections,
  reportRefs,
  validateReport,
  statements,
  mappedFigures,
  sourceIssue,
  type Report,
} from "../src/reporting.ts";
import {
  newInformation,
  newAnnualDocument,
  newComparison,
  lineIndex,
  lineKey,
  compareItem,
  informationSections,
  informationSourceIssue,
  validateCopies,
  type AnnualDocument,
  type Information,
} from "../src/other-information.ts";
import { draftFile } from "../src/report-print.ts";

async function sample() {
  const f = await fixture();
  const figures = mappedFigures(f.p, f.src);
  const lines = statements(f.p, figures).lines;
  const check = {
    ...newComparison(uuid()),
    item: "Year-end cash",
    line: lineKey(lines.find((l) => l.label === "Closing cash")!),
    page: 2,
    amount: "1.00",
  };
  const doc: AnnualDocument = {
    ...newAnnualDocument(uuid()),
    title: "Annual review",
    received: "2026-09-09",
    reference: "Private file G1",
    work: "Compared cash",
    knowledge: "Agrees with audit evidence",
    outcome: "Consistent",
    checks: [check],
  };
  const later: AnnualDocument = {
    ...newAnnualDocument(uuid()),
    title: "Chair letter",
    owner: "Alex",
    request: "Written undertaking requested",
    due: "2026-09-30",
  };
  const a: Information = {
    ...newInformation(),
    arrangements: "Final versions agreed",
    documents: [doc, later],
    conclusion: "Private judgement",
  };
  const p = { ...f.p, otherInformation: a };
  function report(
    d: Partial<AnnualDocument> = {},
    changes: Partial<Information> = {},
  ): Report {
    return {
      ...p,
      otherInformation: { ...a, documents: [{ ...doc, ...d }], ...changes },
    };
  }
  return { ...f, p, lines, figures, check, doc, later, a, reportWith: report };
}
test("Current, prior, signed and very large comparisons use integer cents and disambiguate statement totals", async () => {
  const { check, lines } = await sample();
  const rows = lineIndex(lines);
  assert.equal(compareItem(check, rows).difference, 0n);
  const large = 1234567890123456789012345n;
  const row = {
    statement: "Financial position",
    label: "Total equity",
    current: large,
    prior: -42n,
    total: false,
  };
  const index = lineIndex([...lines, row]);
  assert.equal(
    compareItem(
      { ...check, line: lineKey(row), amount: "12345678901234567890123.46" },
      index,
    ).difference,
    1n,
  );
  assert.equal(
    compareItem(
      { ...check, line: lineKey(row), period: "prior", amount: "-0.43" },
      index,
    ).difference,
    -1n,
  );
  assert.equal(
    compareItem({ ...check, line: lineKey({ ...row, total: true }) }, index)
      .expected,
    100n,
  );
  assert.ok(compareItem({ ...check, amount: "1.001" }, index).error);
  assert.equal(
    compareItem({ ...check, line: "Missing" }, index).difference,
    undefined,
  );
});
test("A difference requires investigation, documented explanation and reassessment against changed amounts", async () => {
  const { p, src, check, reportWith } = await sample();
  reportSchema.parse(p);
  assert.equal(sourceIssue(p, src), "");
  const mismatch = { ...check, amount: "1.01" };
  assert.match(sourceIssue(reportWith({ checks: [mismatch] }), src), /explain/);
  const explained = { ...mismatch, explanation: "Rounding" };
  assert.match(
    sourceIssue(reportWith({ checks: [explained] }), src),
    /conclusion/,
  );
  const resolved = reportWith({
    checks: [explained],
    outcome: "Difference explained",
    investigation: "Recomputed",
  });
  assert.equal(sourceIssue(reportSchema.parse(resolved), src), "");
  assert.match(
    sourceIssue(reportWith({ checks: [{ ...check, line: "Missing" }] }), src),
    /Select/,
  );
  for (const patch of [
    { page: null },
    { amount: "1.001" },
    { item: "" },
    { line: "" },
    { amount: "" },
  ])
    assert.throws(() =>
      reportSchema.parse(reportWith({ checks: [{ ...check, ...patch }] })),
    );
  p.current.financing = "2";
  assert.match(sourceIssue(p, src), /explain/);
});
test("Final versions, investigation and representations for future documents are required", async () => {
  const { p, check, doc, later, reportWith } = await sample();
  for (const patch of [
    { reference: "" },
    { outcome: "Pending" },
    { work: "" },
    { knowledge: "" },
    { received: "2026-09-11" },
    { concerns: "Unexpected KPI" },
    { checks: [check, check] },
  ] as Partial<AnnualDocument>[])
    assert.throws(() => reportSchema.parse(reportWith(patch)));
  for (const patch of [
    { request: "" },
    { owner: "" },
    { due: "2026-09-10" },
    { reference: "Premature" },
    { checks: [check] },
  ])
    assert.throws(() =>
      reportSchema.parse(
        reportWith({}, { documents: [{ ...later, ...patch }] }),
      ),
    );
  assert.throws(() =>
    reportSchema.parse(reportWith({}, { documents: [doc, doc] })),
  );
  reportSchema.parse({
    ...p,
    ready: false,
    otherInformation: newInformation(),
  });
  for (const outcome of [
    "Financial report affected",
    "Understanding revised",
    "Corrected other information",
  ] as const) {
    const d = {
      outcome,
      investigation: "Further work",
      correction: "Requested",
    };
    assert.throws(() => reportSchema.parse(reportWith(d)));
    reportSchema.parse(
      reportWith({ ...d, response: "Retested and addressed" }),
    );
  }
});
test("Other Information depends on receipt, entity status and disclaimer, separately from Other Matter", async () => {
  const { p, later, lines, reportWith } = await sample();
  const future = reportWith({}, { documents: [later] });
  assert.deepEqual(informationSections(future), []);
  const listed = reportWith({}, { documents: [later], listed: true });
  assert.match(informationSections(listed)[0][1], /Chair letter/);
  assert.doesNotMatch(informationSections(listed)[0][1], /nothing to report/);
  assert.ok(informationSourceIssue(listed, lines, false));
  const sections = reportSections(
    { ...p, other: "Previous auditor" },
    "Entity",
  );
  assert.ok(sections.some(([h]) => h === "Other Matter"));
  const body = sections.find(([h]) => h === "Other Information")![1];
  assert.match(body, /nothing to report/);
  assert.doesNotMatch(body, /Private|Chair letter|Written undertaking/);
  const disclaimed: Report = {
    ...p,
    matter: "Evidence limitation",
    pervasive: true,
    opinion: "Disclaimer",
  };
  assert.deepEqual(informationSections(disclaimed), []);
  const mandatory = {
    ...disclaimed,
    otherInformation: { ...p.otherInformation, mandated: true },
  };
  assert.throws(() => reportSchema.parse(mandatory), /law or regulation/);
  mandatory.otherInformation.legalBasis = "Training provision";
  assert.equal(informationSections(reportSchema.parse(mandatory)).length, 1);
});
test("Modified opinions and evidence limitations need a separate assessment", async () => {
  const { p } = await sample();
  for (const opinion of ["Qualified", "Adverse"] as const) {
    const modified: Report = {
      ...p,
      opinion,
      pervasive: opinion === "Adverse",
      matter: "Material misstatement",
    };
    assert.throws(() => reportSchema.parse(modified), /modified opinion/);
    reportSchema.parse({
      ...modified,
      otherInformation: {
        ...p.otherInformation,
        modification: "Not implicated",
      },
    });
  }
  const r = {
    ...p,
    opinion: "Qualified",
    matter: "Evidence limitation",
    otherInformation: {
      ...p.otherInformation,
      modification: "Affected",
      limitation: "Unable to conclude on turnover",
    },
  };
  const s = informationSections(reportSchema.parse(r))[0][1];
  assert.match(s, /Unable to conclude/);
  assert.doesNotMatch(s, /nothing to report/);
  assert.throws(() =>
    reportSchema.parse({ ...r, matter: "Material misstatement" }),
  );
});
test("Uncorrected misstatements require escalation and a report-specific description with no private notes", async () => {
  const { reportWith, figures } = await sample();
  const uncorrected: Partial<AnnualDocument> = {
    outcome: "Uncorrected other information",
    correction: "Private request",
    investigation: "Private work",
    escalation: "Private minutes",
    response: "Private advice",
    description: "Sales overstated by <10%>",
  };
  for (const k of [
    "correction",
    "investigation",
    "escalation",
    "response",
    "description",
  ])
    assert.throws(() =>
      reportSchema.parse(reportWith({ ...uncorrected, [k]: "" })),
    );
  const r = reportSchema.parse(reportWith(uncorrected));
  const html = new TextDecoder().decode(
    draftFile(r, figures, "Entity", uuid(), "Reviewed"),
  );
  assert.match(html, /Sales overstated by &lt;10%&gt;/);
  assert.doesNotMatch(html, /nothing to report|Private/);
});
test("Retained PDF role, engagement and cited pages are checked on replay", async () => {
  const { eng, log, reportWith, review, report, check } = await sample();
  const { doc } = await caseFixture(eng);
  if (doc.payload.kind !== "doc") throw Error();
  const value = { ...doc.payload.value, annualPages: 2 };
  assert.throws(() =>
    eventSchema.parse({ ...doc, payload: { kind: "doc", value } }),
  );
  const annual = event(
    eng,
    { kind: "doc", value: { ...value, confirmationPages: undefined } },
    uuid(),
    [],
    "Alex",
  );
  const p = reportWith({ doc: annual.id, reference: "" });
  const linked = event(eng, p, report.target, [], "Alex");
  const work = [...log, annual, linked, review(linked)];
  const map = new Map(work.map((e) => [e.id, e]));
  assert.ok(reportRefs(p).includes(annual.id));
  validateReport(linked, map);
  assert.throws(() => validateCopies(p, uuid(), map));
  assert.throws(() => validateCopies(p, eng, new Map([[annual.id, doc]])));
  assert.throws(() =>
    validateCopies(
      reportWith({ doc: annual.id, checks: [{ ...check, page: 3 }] }),
      eng,
      map,
    ),
  );
  const raw = await snapshot(work);
  const loaded = await restore(new File([raw], "annual.audit"));
  assert.equal(readiness(loaded).reporting.status, "Reviewed");
  const zip = await JSZip.loadAsync(raw);
  const manifest = JSON.parse(await zip.file("manifest.json")!.async("text"));
  assert.equal(manifest.version, "1.19");
  zip.file("manifest.json", JSON.stringify({ ...manifest, version: "1.18" }));
  await assert.rejects(
    restore(
      new File([await zip.generateAsync({ type: "uint8array" })], "old.audit"),
    ),
    /1.19/,
  );
});
