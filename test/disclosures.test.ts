import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./quality-fixture.ts";
import { event, uuid } from "../src/core.ts";
import { paper } from "../src/pilot.ts";
import { readiness } from "../src/audit.ts";
import { sourcesKey } from "../src/verification.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { accountBasis, newPreparation } from "../src/accounts-pack.ts";
import {
  disclosure,
  disclosureKey,
  profileOptions,
  questions,
  prompts,
  wordingHash,
  disclosureOpen,
  type Framework,
} from "../src/disclosures.ts";
import { reviewedDisclosures } from "../src/accounts-pack.ts";

async function setup(template: Framework = "Company · AASB 1060") {
  const { eng, log, report, review } = await fixture();
  log.push(report, review(report));
  const basis = accountBasis(log),
    draft = newPreparation(basis, template, "Alex");
  draft.policies = ["Synthetic basis", "Policy", "Other matters"];
  draft.notes[1].text = "Cash and deposits";
  draft.notes[1].policy = 2;
  const record = disclosure.parse({
    report: report.id,
    template,
    preparer: "Alex",
    assessment: {
      edition: "AU-1",
      start: "2025-07-01",
      end: "2026-06-30",
      profile: profileOptions[template][0],
      decision: "Applicable",
      authority: "Synthetic reporting basis for 2026",
      rationale: "Evaluated the governing obligations.",
      wording: await wordingHash(draft),
    },
    items: questions(template).map((q, i) => ({
      topic: q.topic,
      status: "Included",
      reference: "Page " + (i + 1),
      ...(i === 15 ? { note: { number: 2, caption: "Cash" } } : {}),
    })),
  });
  const p = paper("Disclosure", "Check");
  p.owner = "Alex";
  p.risk = "Completeness";
  p.assertion = "Presentation";
  p.ready = true;
  p.result = "Inspected";
  p.conclusion = "Addressed";
  const e = event(eng, p, uuid(), [], "Alex");
  e.extensions = { [disclosureKey]: record, [sourcesKey]: basis.source };
  return { log, draft, record, e, review };
}
test("each AU-1 profile binds a complete ordered checklist with explicit exclusions", async () => {
  for (const template of Object.keys(profileOptions) as Framework[]) {
    const { record, e, log } = await setup(template);
    assert.equal(record.items.length, 21);
    validateWorkbenchLinks([...log, e]);
    assert.equal(disclosureOpen(record), false);
    assert.throws(() =>
      disclosure.parse({ ...record, items: record.items.slice(0, 15) }),
    );
    assert.throws(() =>
      disclosure.parse({ ...record, items: record.items.toReversed() }),
    );
    assert.throws(() =>
      disclosure.parse({
        ...record,
        assessment: { ...record.assessment, profile: "Unknown" },
      }),
    );
    assert.throws(() =>
      disclosure.parse({
        ...record,
        assessment: { ...record.assessment, start: "2027-01-01" },
      }),
    );
    record.items[6].status = "Not applicable";
    record.items[6].reference = "  ";
    assert.throws(() => disclosure.parse(record));
    record.items[6].reference = "No inventory activity";
    assert.ok(disclosure.safeParse(record).success);
    record.items[12].status = "Not applicable";
    assert.throws(() => disclosure.parse(record));
  }
});
test("only the exact approved wording, links and reporting revision release an assessed pack", async () => {
  const { record, e, log, draft, review } = await setup();
  assert.equal(await reviewedDisclosures(log, draft), undefined);
  await assert.rejects(
    reviewedDisclosures([...log, e], draft),
    /independently review/,
  );
  const history = [...log, e, review(e)];
  assert.equal((await reviewedDisclosures(history, draft))?.revision, e.id);
  for (const change of [
    (d: typeof draft) => {
      d.policies[1] = "New policy";
    },
    (d: typeof draft) => {
      d.notes[1].text = "Changed";
    },
    (d: typeof draft) => {
      d.notes[1].policy = 1;
    },
  ]) {
    const edited = structuredClone(draft);
    change(edited);
    await assert.rejects(reviewedDisclosures(history, edited), /wording/);
  }
  record.assessment!.decision = "Unresolved";
  assert.ok(readiness(history).invalid.has(e.target));
  await assert.rejects(reviewedDisclosures(history, draft));
  record.assessment!.decision = "Applicable";
  record.items[3].status = "Outstanding";
  assert.ok(readiness(history).invalid.has(e.target));
});
test("period and note links must agree with the report on restore", async () => {
  const { record, e, log } = await setup();
  record.assessment!.end = "2026-07-01";
  assert.throws(() => validateWorkbenchLinks([...log, e]), /period/);
  record.assessment!.end = "2026-06-30";
  record.items[15].note!.number = 1;
  assert.throws(() => validateWorkbenchLinks([...log, e]), /note/);
  record.items[15].status = "Not applicable";
  assert.throws(() => disclosure.parse(record));
});
test("legacy 15-topic records replay but cannot evidence an AU-1 pack", async () => {
  const { record, e, log, review, draft } = await setup();
  e.extensions![disclosureKey] = {
    template: record.template,
    report: record.report,
    preparer: "Alex",
    items: prompts(record.template).map((topic) => ({
      topic,
      status: "Included",
      reference: "Original",
    })),
  };
  validateWorkbenchLinks([...log, e]);
  await assert.rejects(
    reviewedDisclosures([...log, e, review(e)], draft),
    /AU-1/,
  );
});
test("excluded templates allow a separate review of the exclusion but never qualify for export", async () => {
  const { record, e, log, draft, review } = await setup("Association");
  record.assessment!.profile = "Other or unresolved";
  assert.throws(() => disclosure.parse(record));
  record.assessment!.decision = "Outside template";
  record.items[0].status = "Outstanding";
  validateWorkbenchLinks([...log, e]);
  assert.equal(disclosureOpen(record), false);
  await assert.rejects(
    reviewedDisclosures([...log, e, review(e)], draft),
    /excluded/,
  );
});
