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
  governanceSchema,
  governanceTarget,
  validateGovernance,
  newDeficiency,
  newCommunication,
  initialGovernance,
  progress,
  topics,
  type Communication,
  type Governance,
  type Deficiency,
} from "../src/governance.ts";
import { encode, hash } from "../src/bytes.ts";
import { communicationLetter } from "../src/governance-letter.ts";

async function scenario() {
  const f = await fixture();
  const { eng, paper, review, report } = f;
  const data = new TextEncoder().encode("%PDF-1.7 synthetic");
  const pdf = event(
    eng,
    {
      kind: "doc",
      value: {
        name: "communication.pdf",
        data: encode(data),
        hash: await hash(data),
        communicationPages: 1,
        engine: "Test",
        supplier: "",
        date: "",
        invoice: "",
        currency: "",
        cents: 0,
        gst: "",
        abn: "",
      },
    },
    uuid(),
    [],
    "Alex",
  );
  const log = [...f.log, pdf];
  const d: Deficiency = {
    ...newDeficiency(uuid()),
    title: "A & B",
    found: "2026-07-15",
    description: "Missing approval",
    effect: "Unauthorised spending",
    rating: "Significant",
    basis: "Private judgement",
    response: "Under review",
    owner: "Director",
    due: "2026-12-31",
  };
  const board: Communication = {
    ...newCommunication(uuid()),
    recipient: "Board",
    subject: "Audit findings",
    sent: "2026-09-04",
    topics: [...topics],
    items: [d.id],
    record: "Private delivery log",
    doc: pdf.id,
  };
  const management: Communication = {
    ...newCommunication(uuid()),
    audience: "Management",
    recipient: "CEO",
    subject: "Actions",
    sent: "2026-09-05",
    items: [d.id],
    record: "Acknowledged",
    copy: "File A7",
  };
  const p: Governance = {
    ...initialGovernance(),
    ready: true,
    periodEnd: f.p.periodEnd,
    reportDate: f.p.reportDate,
    recipients: "Full board",
    process: "Quarterly",
    scope: "Revenue",
    ethics: "Board only",
    practices: "Policies",
    difficulties: "None",
    findings: "Board issues",
    controls: "Assessed together",
    deficiencies: [d],
    communications: [board, management],
    exchange: "Adequate",
    evaluation: "Timely",
    paper: paper.id,
    conclusion: "Agreed",
  };
  const register = event(eng, p, governanceTarget(eng), [], "Alex");
  const linked = event(
    eng,
    { ...f.p, governanceRevision: register.id },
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
  const check = (v: Governance) =>
    validateGovernance(
      { ...register, payload: governanceSchema.parse(v) },
      new Map(log.map((e) => [e.id, e])),
    );
  return {
    ...f,
    log,
    pdf,
    board,
    management,
    p,
    d,
    register,
    linked,
    work,
    check,
  };
}
const replay = async (events: Event[]) =>
  restore(new File([await snapshot(events)], "governance.audit"));

test("Governance topics, independence, retained copies and two-way evaluation", async () => {
  const { p, check, board, management } = await scenario();
  check(p);
  check({ ...p, deficiencies: [], communications: [{ ...board, items: [] }] });
  for (const patch of [
    { recipients: "" },
    { controls: "" },
    { listed: true },
    { corporations: true },
    { exchange: "Inadequate" },
    { paper: uuid() },
    { communications: [board] },
    { communications: [management] },
  ] as Partial<Governance>[])
    assert.throws(() => check({ ...p, ...patch }));
  check({
    ...p,
    listed: true,
    corporations: true,
    fees: "Audit and other",
    independence: "Network",
    declaration: "Section 307C",
    exchange: "Inadequate",
    consequences: "Revised risk procedures",
  });
  for (const patch of [
    { sent: null },
    { sent: "2026-06-01" },
    { sent: "2026-10-01" },
    { record: "" },
    { doc: uuid() },
    { doc: null },
    { topics: ["Planning"] },
    { items: [uuid()] },
  ] as Partial<Communication>[])
    assert.throws(() =>
      check({ ...p, communications: [{ ...board, ...patch }, management] }),
    );
  const oral: Communication = {
    ...board,
    id: uuid(),
    channel: "Oral",
    doc: null,
    items: [],
    topics: ["Significant findings"],
  };
  const plan: Communication = {
    ...board,
    topics: ["Planning", "Ethics and independence"],
  };
  const mixed = { ...p, communications: [oral, plan, management] };
  check(mixed);
  assert.throws(
    () => check({ ...mixed, writtenFindings: true }),
    /Significant findings/,
  );
  assert.throws(
    () =>
      check({
        ...mixed,
        communications: [
          { ...oral, topics: ["Ethics and independence"] },
          { ...plan, topics: ["Planning", "Significant findings"] },
          management,
        ],
      }),
    /written/,
  );
});
test("Significant combinations, exceptions, oral restrictions and remediation closure", async () => {
  const { p, d, check, board, management } = await scenario();
  const both: Deficiency = {
    ...d,
    rating: "Significant in combination",
    group: "G1",
  };
  const other = { ...both, id: uuid() };
  assert.throws(() => check({ ...p, deficiencies: [both] }), /combination/);
  check({
    ...p,
    deficiencies: [both, other],
    communications: p.communications.map((c) => ({
      ...c,
      items: [both.id, other.id],
    })),
  });
  check({
    ...p,
    communications: [
      board,
      management,
      {
        ...management,
        id: uuid(),
        channel: "Oral",
        copy: "",
        sent: "2026-08-01",
      },
    ],
  });
  const noDirect: Deficiency = {
    ...d,
    management: "Inappropriate",
    exception: "Escalated to board",
  };
  check({ ...p, deficiencies: [noDirect], communications: [board] });
  assert.throws(() => check({ ...p, deficiencies: [noDirect] }), /restricted/);
  assert.throws(
    () =>
      check({
        ...p,
        deficiencies: [{ ...noDirect, exception: "" }],
        communications: [board],
      }),
    /exception/,
  );
  assert.throws(
    () =>
      check({
        ...p,
        communications: [board, { ...management, channel: "Oral", copy: "" }],
      }),
    /written/,
  );
  assert.throws(
    () => check({ ...p, deficiencies: [{ ...d, stage: "Verified" }] }),
    /verification/,
  );
  check({
    ...p,
    deficiencies: [
      {
        ...d,
        stage: "Verified",
        closed: "2026-08-31",
        verification: "Retested",
      },
    ],
  });
  const pending = {
    ...p,
    communications: [{ ...board, sent: null, due: "2026-12-30" }],
  };
  assert.deepEqual(progress(pending, "2026-12-31"), {
    open: 1,
    late: 0,
    significant: 1,
    pending: 1,
    overdue: 1,
  });
  assert.equal(progress(pending, "2027-01-01").late, 1);
});
test("Letters separate audiences and respect control opinion scope", async () => {
  const { p, board, d, management, register } = await scenario();
  const xml = async (v: Governance, c: Communication) => {
    const zip = await JSZip.loadAsync(
      await communicationLetter(v, c, "Entity", register.id),
    );
    return zip.file("word/document.xml")!.async("text");
  };
  const mgmt = await xml(p, management);
  assert.match(mgmt, /A &amp; B/);
  assert.match(mgmt, /Unauthorised spending/);
  assert.match(mgmt, /did not undertake/);
  assert.doesNotMatch(
    mgmt,
    /Board only|Private judgement|Private delivery log|File A7/,
  );
  assert.doesNotMatch(
    await xml({ ...p, controlOpinion: true }, management),
    /did not undertake/,
  );
  assert.match(await xml(p, board), /Board only/);
  await assert.rejects(
    xml(
      { ...p, deficiencies: [{ ...d, management: "Inappropriate" }] },
      management,
    ),
  );
  await assert.rejects(
    xml(p, { ...management, topics: ["Ethics and independence"] }),
  );
});
test("Report and register dates must align", async () => {
  const { work, linked } = await scenario();
  assert.equal(linked.payload.kind, "report");
  assert.throws(
    () =>
      validateReport(
        { ...linked, payload: { ...linked.payload, periodEnd: "2026-05-31" } },
        new Map(work.map((e) => [e.id, e])),
      ),
    /Align/,
  );
});
test("review, revised workpapers, offline revisions and exact report links survive restore", async () => {
  const { p, log, eng, review, register, work, paper, linked } =
    await scenario();
  const a = readiness(await replay(work));
  assert.equal(a.governance.status, "Reviewed");
  assert.equal(a.reporting.status, "Reviewed");
  assert.equal(readiness(work.slice(0, -2)).reporting.status, "Reassess");
  const revised = event(eng, paper.payload, paper.target, [paper.id], "Alex");
  const r = readiness([...work, revised, review(revised)]);
  assert.equal(r.governance.status, "Reassess");
  assert.equal(r.reporting.status, "Reassess");
  const other = event(eng, p, register.target, [], "Sam");
  assert.equal(readiness([...work, other]).governance.status, "Conflict");
  const merge = event(eng, p, register.target, [register.id, other.id], "Alex");
  await assert.rejects(replay([...work, other, merge]), /reconciled/);
  const merged = {
    ...merge,
    payload: { ...p, resolution: "Compared documents" },
  };
  assert.equal(
    readiness(await replay([...work, other, merged])).governance.status,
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
        payload: { ...linked.payload, governanceRevision: paper.id },
      } as Event,
    ]),
    /reference/,
  );
});

test("portable 1.17 index and downgrade protection", async () => {
  const { work, register } = await scenario();
  const z = await JSZip.loadAsync(await snapshot(work));
  assert.deepEqual(
    JSON.parse(await z.file("reporting/governance.json")!.async("text")),
    [register.id],
  );
  const manifest = JSON.parse(await z.file("manifest.json")!.async("text"));
  assert.equal(manifest.version, "1.17");
  z.file("manifest.json", JSON.stringify({ ...manifest, version: "1.16" }));
  await assert.rejects(
    restore(
      new File(
        [await z.generateAsync({ type: "uint8array" })],
        "downgraded.audit",
      ),
    ),
    /1.17/,
  );
});
test(
  "firm server checks governance registers and enforces review roles",
  { timeout: 30000 },
  async () => {
    const { eng, log, register, p, review, linked } = await scenario();
    const users = ["preparer", "reviewer"].map((role, i) => ({
      name: i ? "Manager" : "Alex",
      role,
      token: uuid(),
      engagements: [eng],
    }));
    const port = String(29000 + Math.floor(Math.random() * 7000));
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
            communications: p.communications.map((c) => ({
              ...c,
              doc: uuid(),
            })),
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
