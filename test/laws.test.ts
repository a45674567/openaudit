import { representationFixture } from "./representation-fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import JSZip from "jszip";
import { event, uuid, type Event } from "../src/core.ts";
import { readiness } from "../src/audit.ts";
import { fixture } from "./quality-fixture.ts";
import { restore, snapshot } from "../src/archive.ts";
import { validateReport } from "../src/reporting.ts";
import {
  lawsSchema,
  initialLaws,
  newMatter,
  effects,
  channels,
  externalActions,
  escalationPaths,
  lawsTarget,
  validateLaws,
  type Matter,
  type Laws,
} from "../src/laws.ts";
import { representationTarget, starters } from "../src/representations.ts";

async function scenario(f?: Awaited<ReturnType<typeof fixture>>) {
  f ??= await fixture();
  const { eng, paper, review, report, log } = f;
  const id = uuid();
  const m: Matter = {
    ...newMatter(id),
    facts: "Late filing",
    found: "2026-07-01",
    owner: "Alex",
    stage: "Identified",
    procedures: "Read correspondence",
    effect: effects[1],
    impact: "No penalty",
    discussion: "Manager on 2 July",
    governance: channels[1],
    communicated: "2026-07-03",
    record: "Chair informed",
    escalation: escalationPaths[1],
    advice: "Considered",
    external: externalActions[3],
    decision: "No obligation identified",
    implications: "No change",
  };
  const p: Laws = {
    ...initialLaws(),
    ready: true,
    periodEnd: f.p.periodEnd,
    reportDate: f.p.reportDate,
    framework: "Permits",
    controls: "Calendar",
    enquiries: "Directors",
    correspondence: "Letters",
    obligations: [
      {
        id,
        law: "Licence",
        category: "Other relevant law",
        exposure: "Operating rights",
        testing: "Reviewed renewal",
      },
    ],
    matters: [m],
    request: "Separate letter",
    paper: paper.id,
    conclusion: "No material effect",
  };
  const register = event(eng, p, lawsTarget(eng), [], "Alex");
  const linked = event(
    eng,
    { ...f.p, laws: register.id },
    report.target,
    [report.id],
    "Alex",
  );
  const work = [
    ...log,
    report,
    review(report),
    register,
    review(register),
    linked,
    review(linked),
  ];
  const check = (v: Laws) =>
    validateLaws(
      { ...register, payload: lawsSchema.parse(v) },
      new Map(log.map((e) => [e.id, e])),
    );
  return { ...f, p, m, register, linked, work, check };
}
const replay = async (events: Event[]) =>
  restore(new File([await snapshot(events)], "laws.audit"));
test("ASA 250 procedures, investigation dates, restricted communications and reporting decisions", async () => {
  const { p, m, check } = await scenario();
  check(p);
  check({ ...p, matters: [] });
  assert.throws(() => check({ ...p, obligations: [] }), /references/);
  assert.throws(() => check({ ...p, request: "" }), /request/);
  assert.throws(() => check({ ...p, enquiries: " " }), /enquiries/);
  assert.throws(() => check({ ...p, paper: uuid() }), /workpaper/);
  const assess = (patch: Partial<Matter>) =>
    check({ ...p, matters: [{ ...m, ...patch }] });
  for (const patch of [
    { stage: "Investigating" },
    { communicated: "2026-06-28" },
    { communicated: "2026-10-01" },
    { external: "Undecided" },
    { external: "Reporting required" },
    { escalation: "Unassessed" },
    { intentional: true, governance: channels[3], communicated: null },
    { stage: "Ruled out", effect: effects[3] },
  ] as Partial<Matter>[])
    assert.throws(() => assess(patch));
  assess({
    intentional: true,
    governance: "Prohibited by law",
    communicated: null,
    record: "Restriction reviewed",
    escalation: "Communication prohibited",
    external: "Reporting required",
    reported: "2026-07-05",
  });
});
test("ASA 250.26–28 distinguish reporting effects and preserve judgement for circumstantial limitations", async () => {
  const { p, m, register, work, linked } = await scenario();
  assert.equal(linked.payload.kind, "report");
  const refs = new Map(work.map((v) => [v.id, v]));
  const report = linked.payload;
  for (const [i, matter, opinion] of [
    [3, "Material misstatement", "Adverse"],
    [4, "Evidence limitation", "Disclaimer"],
  ] as const) {
    refs.set(register.id, {
      ...register,
      payload: { ...p, matters: [{ ...m, effect: effects[i] }] },
    });
    assert.throws(() => validateReport(linked, refs), /ASA 250/);
    validateReport(
      { ...linked, payload: { ...report, matter, pervasive: true, opinion } },
      refs,
    );
    validateReport(
      {
        ...linked,
        payload: { ...report, matter, pervasive: false, opinion: "Qualified" },
      },
      refs,
    );
    assert.throws(() =>
      validateReport(
        {
          ...linked,
          payload: {
            ...report,
            matter: i === 3 ? "Evidence limitation" : "Material misstatement",
            opinion: "Qualified",
          },
        },
        refs,
      ),
    );
  }
  refs.set(register.id, {
    ...register,
    payload: { ...p, matters: [{ ...m, effect: effects[5] }] },
  });
  validateReport(linked, refs);
  assert.throws(
    () =>
      validateReport(
        { ...linked, payload: { ...report, reportDate: "2026-09-09" } },
        refs,
      ),
    /Align/,
  );
});
test("Linked ASA 250 requests bind the letter, workpaper and report to specific revisions", async () => {
  const f = await fixture();
  const { p, register, eng, work, linked, review } = await scenario(f);
  const rep = await representationFixture(f);
  const [reference, wording] = starters.find(([k]) => k === "ASA 250")!;
  const letter = event(
    eng,
    {
      ...rep.p,
      clauses: [...rep.p.clauses, { ...rep.p.clauses[0], reference, wording }],
    },
    representationTarget(eng),
    [],
    "Alex",
  );
  const assessment = { ...register, payload: { ...p, letter: letter.id } };
  const refs = new Map([...work, letter, assessment].map((v) => [v.id, v]));
  validateLaws(assessment, refs);
  assert.throws(
    () =>
      validateLaws(
        { ...assessment, payload: { ...assessment.payload, letter: p.paper } },
        refs,
      ),
    /ASA 250/,
  );
  assert.throws(() => validateReport(linked, refs), /Align/);
  const log = [
    ...work.filter(
      (e) =>
        e !== register &&
        e !== linked &&
        !(e.payload.kind === "review" && e.payload.revision === linked.id),
    ),
    rep.pdf,
    letter,
    review(letter),
    assessment,
  ];
  assert.equal(readiness(await replay(log)).laws.status, "Reviewed");
  const revised = event(
    eng,
    letter.payload,
    letter.target,
    [letter.id],
    "Alex",
  );
  assert.equal(
    readiness([...log, revised, review(revised)]).laws.status,
    "Reassess",
  );
});
test("review, revised workpapers, offline revisions and exact report links survive restore", async () => {
  const { p, log, eng, review, register, work, paper, linked } =
    await scenario();
  const a = readiness(await replay(work));
  assert.equal(a.laws.status, "Reviewed");
  assert.equal(a.reporting.status, "Reviewed");
  assert.equal(readiness(work.slice(0, -2)).reporting.status, "Reassess");
  const revised = event(eng, paper.payload, paper.target, [paper.id], "Alex");
  const r = readiness([...work, revised, review(revised)]);
  assert.equal(r.laws.status, "Reassess");
  assert.equal(r.reporting.status, "Reassess");
  const other = event(eng, p, register.target, [], "Sam");
  assert.equal(readiness([...work, other]).laws.status, "Conflict");
  const merge = event(eng, p, register.target, [register.id, other.id], "Alex");
  await assert.rejects(replay([...work, other, merge]), /reconciled/);
  const merged = {
    ...merge,
    payload: { ...p, resolution: "Compared documents" },
  };
  assert.equal(
    readiness(await replay([...work, other, merged])).laws.status,
    "Awaiting review",
  );
  await assert.rejects(
    replay([...log, register, review(register, " Ａlex ")]),
    /review/,
  );
  await assert.rejects(
    replay([
      ...log,
      { ...register, payload: { ...p, ready: false } },
      review(register),
    ]),
    /review/,
  );
  await assert.rejects(
    replay([
      ...work.slice(0, -2),
      {
        ...linked,
        payload: { ...linked.payload, laws: paper.id },
      } as Event,
    ]),
    /reference/,
  );
});

test("portable 1.15 index and downgrade protection", async () => {
  const { work, register } = await scenario();
  const z = await JSZip.loadAsync(await snapshot(work));
  assert.deepEqual(
    JSON.parse(await z.file("planning/laws.json")!.async("text")),
    [register.id],
  );
  const manifest = JSON.parse(await z.file("manifest.json")!.async("text"));
  assert.equal(manifest.version, "1.15");
  z.file("manifest.json", JSON.stringify({ ...manifest, version: "1.14" }));
  await assert.rejects(
    restore(
      new File(
        [await z.generateAsync({ type: "uint8array" })],
        "downgraded.audit",
      ),
    ),
    /1.15/,
  );
});
test(
  "firm server checks laws registers and enforces review roles",
  { timeout: 30000 },
  async () => {
    const { eng, log, register, p, review, linked } = await scenario();
    const users = ["preparer", "reviewer"].map((role, i) => ({
      name: i ? "Manager" : "Alex",
      role,
      token: uuid(),
      engagements: [eng],
    }));
    const port = String(47000 + Math.floor(Math.random() * 7000));
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: port,
        AUDIT_DB: ":memory:",
        AUDIT_USERS: JSON.stringify(users),
      },
    });
    try {
      await once(proc.stdout, "data");
      const send = async (e: Event, i = e.payload.kind === "review" ? 1 : 0) =>
        (
          await fetch("http://127.0.0.1:" + port + "/api/sync", {
            method: "POST",
            headers: { Authorization: "Bearer " + users[i].token },
            body: JSON.stringify({ eng, cursor: 0, events: [e] }),
          })
        ).status;
      for (const e of log) assert.equal(await send(e), 200, e.payload.kind);
      assert.equal(
        await send({
          ...register,
          payload: {
            ...p,
            paper: uuid(),
          },
        }),
        400,
      );
      assert.equal(await send(register, 1), 403);
      assert.equal(await send(register), 200);
      assert.equal(await send(review(register), 0), 403);
      assert.equal(await send(review(register)), 200);
      assert.equal(await send(linked), 200);
    } finally {
      proc.kill();
    }
  },
);
