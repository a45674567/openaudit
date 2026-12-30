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
      data: { kind: "Methodology", ...body, status: "Draft" },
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
    const draft = planDraft(profile, {}, "Investigate overrides", "Alex", ed);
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
  checkEdition([original], second);
  const updated = create(second);
  assert.throws(() => checkEdition([original, updated], edition), /older/i);
  assert.throws(() =>
    checkEdition([original], { ...edition, title: "Changed" }),
  );
  assert.throws(() =>
    checkEdition([original], { ...edition, revision: uuid() }),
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
    });
    await post(0, "firm", request([system]));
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
    const result = await (
      await post(4, "sync", { ...sync, methodologies: true })
    ).json();
    assert.deepEqual(result.events, [root, risk]);
    assert.ok(!JSON.stringify(result.events).includes("Compared with policy"));
    await post(4, "sync", { ...sync, events: [] }, 426);
  } finally {
    child.kill();
  }
});
