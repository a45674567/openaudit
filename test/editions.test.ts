import { standards } from "../src/standards.ts";
import type { Event as EntryEvent } from "../src/core.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  appendEntry,
  firmState,
  readJournal,
  approvedEdition,
  type Entry,
} from "../src/firm.ts";
import { event, uuid } from "../src/core.ts";
import { restore, snapshot } from "../src/archive.ts";
import {
  planDraft,
  programmeInfo,
  recommendations,
  decisions,
  checkEdition,
} from "../src/programme.ts";
import { readEdition, type Edition } from "../src/methodology.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { riskFixture } from "./risk-fixture.ts";
const [system] = readJournal(
  JSON.parse(readFileSync("examples/firm.json", "utf8")).entries,
);
const rule = {
  when: "fraud",
  assertion: "Occurrence",
  method: "Test of details",
  procedure: "Compare post-close credit notes to dispatch records.",
} as const;
const body = {
  title: "Revenue cut-off",
  area: "Revenue" as const,
  edition: 1,
  rules: [rule],
};
const period = {
  label: "2026",
  start: "2025-07-01",
  end: "2026-06-30",
  standards: "Synthetic ASA 315 and 330 compilation register, edition A",
};
const review = {
  start: period.start,
  end: period.end,
  note: "Checked the reporting dates and applicable compilations against the synthetic terms.",
};
function setup() {
  const id = uuid();
  const draft = appendEntry(
    [system],
    {
      id,
      target: id,
      at: "2026-06-10T10:00:00.000Z",
      by: "Author",
      date: "2026-06-10",
      system: system.id,
      change: "",
      parents: [],
      data: {
        kind: "Methodology",
        ...body,
        period,
        status: "Draft",
      },
    },
    "officer",
  );
  const approval = appendEntry(
    [system, draft],
    {
      ...draft,
      id: uuid(),
      parents: [id],
      by: "Director",
      change: "Compared with policy 9.",
      data: { ...draft.data, status: "Approved" },
    },
    "director",
  );
  const journal = [system, draft, approval];
  return {
    draft,
    approval,
    journal,
    edition: approvedEdition(journal, approval.id, "2026-06-11"),
  };
}
const profile = {
  area: "Revenue" as const,
  exposure: false,
  significant: false,
  outsourced: false,
  reliance: false,
  fraud: true,
};
test("only the uncontested current edition can be distributed and approval cannot change its content", () => {
  const { draft, approval, journal, edition } = setup();
  assert.throws(() => approvedEdition([system, draft], draft.id, "2026-06-11"));
  assert.throws(() => approvedEdition(journal, approval.id, "2026-05-01"));
  assert.throws(
    () => appendEntry([system, draft], approval, "officer"),
    /director/i,
  );
  assert.throws(
    () =>
      appendEntry(
        [system, draft],
        { ...approval, by: "  AUTHOR " },
        "director",
      ),
    /independent/i,
  );
  assert.throws(
    () =>
      readJournal([
        system,
        draft,
        { ...approval, data: { ...approval.data, title: "Another" } },
      ]),
    /unchanged/i,
  );
  assert.throws(() =>
    readJournal([
      system,
      { ...draft, data: { ...draft.data, status: "Approved" } },
    ]),
  );
  const next = {
    ...draft,
    id: uuid(),
    parents: [approval.id],
    change: "More testing",
    data: { ...draft.data, edition: 2 },
  };
  assert.throws(
    () => appendEntry(journal, { ...next, data: draft.data }),
    /edition/i,
  );
  const revised = appendEntry(journal, next, "officer");
  assert.throws(() =>
    approvedEdition([...journal, revised], approval.id, "2026-06-11"),
  );
  const concurrent = { ...next, id: uuid(), parents: [draft.id] };
  const fork = readJournal([...journal, concurrent]);
  assert.equal(firmState(fork, "2026-06-11").conflicts.length, 1);
  assert.throws(() => approvedEdition(fork, approval.id, "2026-06-11"));
  const final = appendEntry(
    fork,
    {
      ...next,
      parents: [approval.id, concurrent.id],
      data: { ...draft.data, edition: 3 },
    },
    "officer",
  );
  assert.equal(firmState([...fork, final], "2026-06-11").conflicts.length, 0);
  const withdrawn = appendEntry(
    journal,
    {
      ...approval,
      id: uuid(),
      parents: [approval.id],
      change: "Withdraw after review",
      data: { ...approval.data, status: "Withdrawn" },
    },
    "director",
  );
  assert.throws(() =>
    approvedEdition([...journal, withdrawn], withdrawn.id, "2026-06-11"),
  );
  assert.deepEqual(edition.rules, [rule]);
  assert.ok(
    !JSON.stringify(edition).match(
      /Director|Author|policy 9|Jamie Lee|personnel/,
    ),
  );
});
test("strict file schema, exact area and bounded conditional additions", async () => {
  const { edition } = setup();
  const file = (value: unknown) =>
    new File([JSON.stringify(value)], "edition.json");
  assert.deepEqual(await readEdition(file(edition)), edition);
  for (const bad of [
    { ...edition, by: "Name" },
    { ...edition, rules: [] },
    { ...edition, rules: [rule, rule] },
    { ...edition, rules: [{ ...rule, when: "script" }] },
    { ...edition, rules: [{ ...rule, procedure: "=1" }] },
    { ...edition, edition: 0 },
  ]) {
    await assert.rejects(readEdition(file(bad)));
  }
  await assert.rejects(
    readEdition(new File([" ".repeat(128001)], "edition.json")),
  );
  assert.throws(
    () => recommendations({ ...profile, area: "Debt" }, edition),
    /area/i,
  );
  for (const when of [
    "always",
    "fraud",
    "exposure",
    "significant",
    "reliance",
    "outsourced",
  ] as const) {
    const e = { ...edition, rules: [{ ...rule, when }] };
    const off = { ...profile, fraud: false };
    assert.equal(
      recommendations(off, e).length,
      recommendations(off).length + Number(when === "always"),
    );
    const on = when === "always" ? off : { ...off, [when]: true };
    assert.equal(recommendations(on, e).at(-1)?.procedure, rule.procedure);
  }
});
test("pinned editions survive both formats, never imply engagement approval and reject altered or stale reuse", async () => {
  const { edition } = setup(),
    { root, eng } = riskFixture();
  function create(ed: Edition) {
    const draft = planDraft(
      profile,
      {},
      "Investigate overrides",
      "Alex",
      ed,
      review,
    );
    const first = event(eng, draft.payload, uuid(), [], "Alex");
    first.extensions = draft.extensions;
    return first;
  }
  const original = create(edition);
  const second = {
    ...edition,
    revision: uuid(),
    edition: 2,
    rules: [{ ...rule, procedure: "Inspect returns and subsequent rebates." }],
  };
  checkEdition([root, original], second);
  const updated = create(second);
  assert.throws(
    () => checkEdition([root, original, updated], edition),
    /older/i,
  );
  assert.throws(() =>
    checkEdition([root, original], { ...edition, title: "Changed" }),
  );
  assert.throws(() =>
    checkEdition([root, original], { ...edition, revision: uuid() }),
  );
  const log = [root, original, updated];
  for (const v2 of [false, true]) {
    const restored = await restore(
      new File([await snapshot(log, v2)], "two.audit"),
    );
    const risks = restored.filter((e) => e.payload.kind === "risk");
    assert.deepEqual(
      risks.map((r) => decisions(programmeInfo(r)!.basis).at(-1)?.procedure),
      [rule.procedure, second.rules[0].procedure],
    );
    assert.ok(
      risks.every((e) => e.payload.kind === "risk" && !e.payload.ready),
    );
  }
  const changed = create(edition);
  if (changed.payload.kind !== "risk") throw Error();
  changed.payload.steps.at(-1)!.procedure = "Different";
  assert.throws(() => validateWorkbenchLinks([...log, changed]));
  const spoofed = create({ ...edition, title: "Secretly different" });
  assert.throws(() => validateWorkbenchLinks([...log, spoofed]));
});

test("a team edition requires a director, stays out of the engagement feed and enforces client capability", async () => {
  const { spawn } = await import("node:child_process");
  const { readyPort } = await import("./server-start.ts");
  const { draft, approval, edition } = setup();
  const firm = uuid(),
    eng = uuid();
  const users = [
    system.by,
    draft.by,
    approval.by,
    "Operator",
    "Engagement manager",
  ].map((name, i) => ({
    name,
    token: uuid(),
    role: "manager",
    engagements: [eng],
    qualityFirm: i === 4 ? undefined : firm,
    qualityRole:
      i === 4 ? undefined : [0, 2].includes(i) ? "director" : "officer",
  }));
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: "0",
      HOST: "127.0.0.1",
      AUDIT_DB: ":memory:",
      AUDIT_POSTGRES: "",
      AUDIT_USERS: JSON.stringify(users),
    },
  });
  try {
    const port = await readyPort(child);
    async function post(
      user: number,
      path: string,
      body: object,
      status = 200,
    ) {
      const response = await fetch(
        "http://127.0.0.1:" + port + "/api/" + path,
        {
          method: "POST",
          headers: { Authorization: "Bearer " + users[user].token },
          body: JSON.stringify(body),
        },
      );
      assert.equal(response.status, status);
      return response;
    }
    const request = (pending: Entry[], prefix: Entry[] = []) => ({
      pending,
      cursor: prefix.length,
      last: prefix.at(-1)?.id ?? null,
      firm,
      methodologies: true,
      methodologyPeriods: true,
    });
    await post(0, "firm", request([system]));
    await post(
      1,
      "firm",
      { ...request([draft], [system]), methodologyPeriods: false },
      426,
    );
    await post(1, "firm", request([draft], [system]));
    const prefix = [system, draft];
    await post(
      3,
      "firm",
      request([{ ...approval, by: "Operator" }], prefix),
      400,
    );
    await post(
      2,
      "firm",
      request(
        [{ ...approval, data: { ...approval.data, title: "Rewritten" } }],
        prefix,
      ),
      400,
    );
    await post(2, "firm", request([approval], prefix));
    await post(4, "firm", request([]), 403);
    await post(2, "firm", { ...request([]), methodologies: false }, 426);
    const rows = readJournal(
      (await (await post(1, "firm", request([]))).json()).entries,
    );
    assert.deepEqual(approvedEdition(rows, approval.id, "2026-07-01"), edition);
    const plan = planDraft(
      profile,
      {},
      "Cut-off work",
      "Engagement manager",
      edition,
      review,
    );
    const root = event(
      eng,
      { kind: "eng", name: "Demo", period: "2026" },
      eng,
      [],
      "Engagement manager",
    );
    const risk = event(eng, plan.payload, uuid(), [], "Engagement manager");
    risk.extensions = plan.extensions;
    const sync = { eng, cursor: 0, programmes: true, events: [root, risk] };
    await post(4, "sync", sync, 426);
    await post(4, "sync", { ...sync, methodologies: true }, 426);
    const capable = { ...sync, methodologies: true, methodologyPeriods: true };
    await post(
      4,
      "sync",
      {
        ...capable,
        events: [
          { ...root, payload: { ...root.payload, period: "2025" } },
          risk,
        ],
      },
      400,
    );
    const result = await (await post(4, "sync", capable)).json();
    assert.deepEqual(result.events, [root, risk]);
    await post(
      4,
      "sync",
      {
        ...capable,
        events: [
          { ...root, id: uuid(), payload: { ...root.payload, period: "2027" } },
        ],
      },
      400,
    );
    assert.ok(!JSON.stringify(result.events).includes("Compared with policy"));
    await post(4, "sync", { ...sync, events: [] }, 426);
    await post(4, "sync", { ...sync, methodologies: true, events: [] }, 426);
  } finally {
    child.kill();
  }
});

test("the director approves the exact reporting dates and public standards references", async () => {
  const { draft, approval, edition } = setup();
  assert.equal(edition.format, "OpenAudit Methodology 2");
  assert.deepEqual(edition.period, period);
  const legacy = readJournal(
    [system, draft, approval].map((r) => {
      if (r.data.kind !== "Methodology") return r;
      const { period, ...data } = r.data;
      return { ...r, data };
    }),
  );
  assert.throws(
    () => approvedEdition(legacy, approval.id, "2026-06-11"),
    /reporting period/i,
  );
  const read = (value: unknown) =>
    readEdition(new File([JSON.stringify(value)], "rules.json"));
  assert.deepEqual(await read(edition), edition);
  for (const bad of [
    { start: "2025-02-29" },
    { start: "2026-07-01" },
    { standards: " " },
    { label: " " },
    { standards: "=1" },
    { end: "2026-06-31" },
  ]) {
    const altered = { ...period, ...bad };
    await assert.rejects(read({ ...edition, period: altered }));
    assert.throws(() =>
      readJournal([
        system,
        { ...draft, data: { ...draft.data, period: altered } },
      ]),
    );
  }
  for (const altered of [
    { ...period, standards: "Substituted" },
    { ...period, start: "2025-07-02" },
  ]) {
    assert.throws(
      () =>
        readJournal([
          system,
          draft,
          { ...approval, data: { ...approval.data, period: altered } },
        ]),
      /unchanged/,
    );
  }
  await assert.rejects(read({ ...edition, period: undefined }));
  await assert.rejects(read({ ...edition, format: "OpenAudit Methodology 1" }));
});
test("period checks bind the assessment to the engagement and survive migration", async () => {
  const { edition } = setup(),
    { root, eng } = riskFixture();
  const wrong = { ...root, payload: { ...root.payload, period: "2025" } };
  checkEdition([root], edition);
  assert.throws(() => checkEdition([wrong], edition), /reporting period/i);
  assert.throws(() => checkEdition([], edition));
  const draft = (r?: typeof review) =>
    planDraft(profile, {}, "Revenue testing", "Alex", edition, r);
  for (const bad of [
    undefined,
    { ...review, note: " " },
    { ...review, start: "2025-07-02" },
    { ...review, end: "2026-06-29" },
  ])
    assert.throws(() => draft(bad));
  assert.throws(() =>
    planDraft(profile, {}, "test", "Alex", undefined, review),
  );
  const d = draft(review);
  const first = event(eng, d.payload, uuid(), [], "Alex");
  first.extensions = d.extensions;
  assert.throws(
    () => validateWorkbenchLinks([wrong, first]),
    /reporting period/i,
  );
  const second = event(
    eng,
    { ...d.payload, controls: "Synthetic change" },
    first.target,
    [first.id],
    "Alex",
  );
  second.extensions = structuredClone(d.extensions);
  second.extensions["org.openaudit.programme"].basis.periodReview.note =
    "Substituted";
  assert.throws(() => validateWorkbenchLinks([root, first, second]));
  for (const v2 of [false, true]) {
    const result = await restore(
      new File([await snapshot([root, first], v2)], "test.audit"),
    );
    assert.deepEqual(
      programmeInfo(result.find((e) => e.id === first.id)!).basis.periodReview,
      review,
    );
  }
});

test("completion flags parallel period conflicts until an independent retirement review, keeping legacy dates manual", () => {
  const { root, eng } = riskFixture();
  const { edition } = setup();
  function make(ed: Edition) {
    const d = planDraft(
      profile,
      {},
      "Synthetic planning",
      "Alex",
      ed,
      ed.period ? { ...review, start: ed.period.start } : undefined,
    );
    const r = event(eng, d.payload, uuid(), [], "Alex");
    r.extensions = d.extensions;
    return r;
  }
  const row = (...events: EntryEvent[]) =>
    standards([root, ...events]).checks.find(
      (c) => c.code === "methodology-period",
    );
  const a = make(edition);
  const legacyFile: Edition = {
    ...body,
    format: "OpenAudit Methodology 1",
    series: uuid(),
    revision: uuid(),
  };
  const legacy = make(legacyFile);
  validateWorkbenchLinks([root, legacy]);
  assert.throws(() => checkEdition([root], legacyFile), /legacy/i);
  assert.equal(row(legacy)?.result, "Manual");
  assert.equal(row(a)?.result, "Attention");
  const other = {
    ...edition,
    series: uuid(),
    revision: uuid(),
    period: { ...period, start: "2025-07-02" },
  };
  assert.throws(() => checkEdition([root, a], other), /dates differ/i);
  const b = make(other);
  const submit = (e: EntryEvent, retirement: string) => {
    if (e.payload.kind !== "risk") throw Error();
    const submitted = event(
      eng,
      { ...e.payload, controls: "Cut-off testing", ready: true, retirement },
      e.target,
      [e.id],
      "Alex",
    );
    submitted.extensions = e.extensions;
    return submitted;
  };
  const approve = (e: EntryEvent) =>
    event(
      eng,
      {
        kind: "review",
        revision: e.id,
        text: "Reviewed dates and procedure scope.",
      },
      e.target,
      [],
      "Jules",
    );
  const submitted = submit(a, "");
  const initial = [a, submitted, approve(submitted)];
  assert.equal(row(...initial)?.result, "Recorded");
  const retirement = submit(b, "Remove duplicate dated programme");
  const history = [...initial, b, retirement];
  assert.match(row(...history)!.detail, /inconsistent/i);
  assert.equal(row(...history)?.result, "Attention");
  const final = [...history, approve(retirement)];
  validateWorkbenchLinks([root, ...final]);
  assert.equal(row(...final)?.result, "Recorded");
  checkEdition([root, ...final], edition);
});
