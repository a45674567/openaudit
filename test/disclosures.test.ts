import { spawn } from "node:child_process";
import { readyPort } from "./server-start.ts";
import type { Event } from "../src/core.ts";
import { affectedNotes } from "../src/disclosure-impact.ts";
import { returnedKey, returned, retest } from "../src/returned.ts";
import { snapshot, restore } from "../src/archive.ts";
import { accountsWord, accountsWorkbook } from "../src/accounts-export.ts";
import { draftAccounts, savePreparation } from "../src/accounts-pack.ts";
import { checkCopies, checkDraftFiles } from "../src/export-check.ts";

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

async function impactFixture(word = true) {
  const fx = await setup();
  const { log, e, record, review } = fx;
  const p = paper("Return", "Compare");
  Object.assign(p, {
    ready: true,
    owner: "Pat",
    result: "Change in Note 2",
    risk: "Disclosure",
    assertion: "Presentation",
    conclusion: "Follow up.",
  });
  const source = event(e.eng, p, uuid(), [], "Pat");
  const data = returned.parse({
    template: record.template,
    report: record.report,
    checkedBy: "Pat",
    file: word ? "copy.docx" : "copy.xlsx",
    preparation: "2".repeat(64),
    [word ? "word" : "workbook"]: "1".repeat(64),
    checks: 40,
    previous: null,
    restart: false,
    cleared: [],
    findings: [
      {
        cell: word ? "Word!P12" : "Notes!I3",
        check: word ? "Word comparison" : "Draft comparison",
        label: "Note 2 · Cash",
        expected: "Cash and deposits",
        observed: "Cash",
        explanation: "Changed after review.",
      },
    ],
  });
  source.extensions = {
    [sourcesKey]: e.extensions![sourcesKey],
    [returnedKey]: data,
  };
  const first = {
    ...source,
    id: uuid(),
    payload: { ...source.payload, ready: false },
  };
  source.parents = [first.id];
  const approval = review(source);
  const response = {
    revision: source.id,
    review: approval.id,
    topic: 16,
    conclusion: "Confirmed note 2 includes deposits.",
  };
  const linked = structuredClone(e);
  linked.extensions![disclosureKey] = disclosure.parse({
    ...record,
    assessment: {
      ...record.assessment,
      evidence: { accountsBy: "Alex", returns: [response] },
    },
  });
  return {
    ...fx,
    linked,
    source,
    approval,
    data,
    response,
    events: [...log, first, source, approval, linked, review(linked)],
  };
}

test("new returns reopen an approved disclosure even before anyone starts a reassessment", async () => {
  const { e, log, draft, review, record } = await setup();
  const saved = event(e.eng, paper("Excel", "Compare"), uuid(), [], "Pat");
  saved.extensions = {
    [sourcesKey]: e.extensions![sourcesKey],
    [returnedKey]: {
      template: record.template,
      report: record.report,
      checkedBy: "Pat",
      file: "copy.xlsx",
      preparation: "1".repeat(64),
      workbook: "2".repeat(64),
      checks: 20,
      previous: null,
      restart: false,
      cleared: [],
      findings: [],
    },
  };
  const history = [...log, e, review(e), saved];
  assert.ok(readiness(history).invalid.has(e.target));
  await assert.rejects(reviewedDisclosures(history, draft));
  saved.extensions[returnedKey].template = "Charity";
  assert.ok(!readiness(history).invalid.has(e.target));
});

test("both formats require the exact reviewed return, including clean retests, conflicts and archive replay", async () => {
  for (const word of [true, false]) {
    const { events, source, linked, draft, review, data } =
      await impactFixture(word);
    validateWorkbenchLinks(events);
    assert.equal(
      (await reviewedDisclosures(events, draft))?.revision,
      linked.id,
    );
    const restored = await restore(
      new File([await snapshot(events, true)], "Reassessed.audit"),
    );
    assert.equal(
      (await reviewedDisclosures(restored, draft))?.revision,
      linked.id,
    );
    const newer = event(
      source.eng,
      { ...source.payload, ready: false },
      source.target,
      [source.id],
      "Pat",
    );
    newer.extensions = {
      ...source.extensions,
      [returnedKey]: retest({ ...data, findings: [] }, source),
    };
    const later = [...events, newer];
    validateWorkbenchLinks(later);
    assert.ok(readiness(later).invalid.has(linked.target));
    await assert.rejects(reviewedDisclosures(later, draft));
    const conflict = { ...source, id: uuid() };
    assert.ok(readiness([...events, conflict]).invalid.has(linked.target));
    const detached = {
      ...linked,
      id: uuid(),
      parents: [linked.id],
      extensions: undefined,
    };
    assert.throws(
      () => validateWorkbenchLinks([...events, detached]),
      /disclosure/i,
    );
    assert.throws(
      () => validateWorkbenchLinks([...events, review(linked, "Ａlex ")]),
      /disclosure/i,
    );
    const approvedByWriter = events.map((v) =>
      v === linked ? { ...linked, by: "Jordan" } : v,
    );
    assert.throws(() => validateWorkbenchLinks(approvedByWriter), /author/i);
  }
});

test("missing, duplicated, wrong or self-reviewed disclosure evidence is refused", async () => {
  const { linked, events, approval, response, source } = await impactFixture();
  for (const change of [
    { review: uuid() },
    { revision: linked.id },
    { topic: 0 },
    { topic: 22 },
    { conclusion: "  " },
    {},
  ]) {
    const copy = structuredClone(linked);
    copy.extensions![disclosureKey].assessment.evidence.returns = [
      { ...response, ...change },
      ...(!Object.keys(change).length ? [response] : []),
    ];
    assert.throws(() =>
      validateWorkbenchLinks(events.map((e) => (e === linked ? copy : e))),
    );
  }
  assert.throws(() =>
    validateWorkbenchLinks(
      events.map((e) => (e === approval ? { ...e, by: source.by } : e)),
    ),
  );
});

test("an assessed receipt binds the reviewed disclosure file and detects stale handoffs", async () => {
  const { events, linked, draft, source } = await impactFixture();
  const basis = accountBasis(events);
  const d = draftAccounts(events, draft);
  const record = await reviewedDisclosures(events, draft);
  const files = {
    "Draft accounts.docx": await accountsWord(d),
    "Draft accounts.xlsx": await accountsWorkbook(d),
    "Preparation.json": savePreparation(basis, draft),
    "facts.json": new TextEncoder().encode(JSON.stringify(d)),
    "disclosures.json": new TextEncoder().encode(
      JSON.stringify(record, null, 2),
    ),
  };
  const receipt = await checkDraftFiles(events, d, files);
  assert.equal(receipt.format, "OpenAudit draft checks 2");
  const selection = [
    new File([JSON.stringify(receipt)], "Draft checks.json"),
    ...Object.entries(files).map(([name, b]) => new File([b], name)),
  ];
  assert.deepEqual(await checkCopies(d.report, selection, events), []);
  await assert.rejects(
    checkCopies(d.report, selection.slice(0, -1), events),
    /exactly/,
  );
  const edited = new File(["{}"], "disclosures.json");
  assert.deepEqual(
    await checkCopies(d.report, [...selection.slice(0, -1), edited], events),
    ["disclosures.json"],
  );
  await assert.rejects(
    checkDraftFiles(events, d, {
      ...files,
      "disclosures.json": new TextEncoder().encode("{}"),
    }),
    /disclosure/i,
  );
  await assert.rejects(
    checkCopies(d.report, selection, [
      ...events,
      { ...source, id: uuid(), parents: [source.id] },
    ]),
    /review|reassess/i,
  );
  await assert.rejects(
    checkCopies(
      d.report,
      selection,
      events.filter((e) => e.target !== linked.target),
    ),
    /disclosure/i,
  );
});

test("affected note hints use the original note order and shared policy links", async () => {
  const { data } = await impactFixture();
  const hints = (cell: string, label = "") =>
    affectedNotes({ ...data.findings[0], cell, label }, [
      { policy: 2 },
      { policy: null },
      { policy: 2 },
    ]);
  assert.deepEqual(hints("Notes!I3"), [2]);
  assert.deepEqual(hints("Policies!B3"), [1, 3]);
  assert.deepEqual(hints("Word!P23", "Policy 2 · Cost"), [1, 3]);
  assert.deepEqual(hints("Word!P24", "Note 2 · Inventory"), [2]);
  assert.deepEqual(hints("Other!I3", "Note 2 · Inventory"), []);
  assert.deepEqual(hints("Notes!A1"), []);
});

test(
  "firm sync requires current disclosure clients, linked evidence and separate reviewers",
  { timeout: 45000 },
  async () => {
    const { events, linked, review } = await impactFixture(false);
    const eng = linked.eng;
    const users = ["Alex", "Manager", "Pat"].map((name, i) => ({
      name,
      token: uuid(),
      role: i === 1 ? "reviewer" : "manager",
      engagements: [eng],
    }));
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        AUDIT_DB: ":memory:",
        AUDIT_USERS: JSON.stringify(users),
      },
    });
    try {
      const port = await readyPort(proc);
      async function send(
        e?: Event,
        i = e?.payload.kind === "review" ? 1 : 0,
        disclosureReturns = true,
      ) {
        const res = await fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + users[i].token },
          body: JSON.stringify({
            eng,
            cursor: 0,
            events: e ? [e] : [],
            disclosureReturns,
          }),
        });
        await res.text();
        return res.status;
      }

      for (const e of events.slice(0, -2))
        assert.equal(
          await send(
            e,
            e.by === "Pat" ? 2 : e.payload.kind === "review" ? 1 : 0,
          ),
          200,
        );
      assert.equal(await send(linked, 0, false), 426);
      assert.equal(await send(linked, 2), 403);
      const broken = structuredClone(linked);
      broken.extensions![disclosureKey].assessment.evidence.returns[0].review =
        uuid();
      assert.equal(await send(broken), 400);
      assert.equal(await send(linked), 200);
      assert.equal(await send(undefined, 0, false), 426);
      const submit = { ...linked, id: uuid(), by: "Pat", parents: [linked.id] };
      assert.equal(await send({ ...submit, extensions: undefined }, 2), 400);
      assert.equal(await send(submit, 2), 200);
      assert.equal(await send(review(submit, "Alex"), 0), 403);
      assert.equal(await send(review(submit)), 200);
    } finally {
      proc.kill();
    }
  },
);
