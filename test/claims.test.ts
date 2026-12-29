import { readyPort } from "./server-start.ts";
import { representationFixture } from "./representation-fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import JSZip from "jszip";
import { event, uuid, type Event } from "../src/core.ts";
import { readiness } from "../src/audit.ts";
import { fixture } from "./quality-fixture.ts";
import { restore, snapshot } from "../src/archive.ts";
import { validateReport } from "../src/reporting.ts";
import {
  claimsSchema,
  claimsTarget,
  validateClaims,
  newClaim,
  newEnquiry,
  initialClaims,
  requestStatus,
  totalProvision,
  disagreements,
  type Enquiry,
  type Claims,
  type Claim,
} from "../src/claims.ts";
import { encode, hash } from "../src/bytes.ts";
import { counselLetter } from "../src/claims-letter.ts";
import { representationTarget, starters } from "../src/representations.ts";

async function scenario(f?: Awaited<ReturnType<typeof fixture>>) {
  f ??= await fixture();
  const { eng, paper, review, report } = f;
  const data = new TextEncoder().encode("%PDF-1.7 synthetic");
  const pdf = event(
    eng,
    {
      kind: "doc",
      value: {
        name: "response.pdf",
        data: encode(data),
        hash: await hash(data),
        claimPages: 2,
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
  const m: Claim = {
    ...newClaim(uuid()),
    title: "A & B",
    risk: true,
    management: "Costs < 9000",
    treatment: "Provision",
    provision: "4321.07",
    assessment: "Internal assessment",
    disclosure: "Note 7",
  };
  const r: Enquiry = {
    ...newEnquiry(uuid()),
    counsel: "North & Co",
    items: [m.id],
    address: "Sydney",
    sent: "2026-08-01",
    due: "2026-09-01",
    dispatch: "Under auditor control",
    outcome: "Response received",
    received: "2026-08-30",
    asAt: "2026-08-29",
    doc: pdf.id,
    page: 2,
    disagreement: "No material disagreement",
    assessment: "Confirmed directly",
    result: "Sufficient evidence",
  };
  const p: Claims = {
    ...initialClaims(),
    ready: true,
    periodEnd: f.p.periodEnd,
    reportDate: f.p.reportDate,
    enquiries: "Directors",
    minutes: "Minutes and correspondence",
    expenses: "Legal ledger reviewed",
    strategy: "External",
    matters: [m],
    requests: [r],
    replyTo: "Our auditor",
    updateDate: "2026-09-10",
    update: "No new cases",
    request: "Separate letter",
    paper: paper.id,
    conclusion: "Agreed",
  };
  const register = event(eng, p, claimsTarget(eng), [], "Alex");
  const linked = event(
    eng,
    { ...f.p, claims: register.id },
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
  const check = (v: Claims) =>
    validateClaims(
      { ...register, payload: claimsSchema.parse(v) },
      new Map(log.map((e) => [e.id, e])),
    );
  return { ...f, log, pdf, r, p, m, register, linked, work, check };
}
const replay = async (events: Event[]) =>
  restore(new File([await snapshot(events)], "claims.audit"));

test("Claims require identification work, coverage, correct cents and final enquiries", async () => {
  const { p, m, r, check } = await scenario();
  check(p);
  check({ ...p, matters: [], requests: [] });
  for (const patch of [
    { expenses: "" },
    { minutes: "" },
    { enquiries: "" },
    { strategy: "" },
    { updateDate: "2026-07-10" },
    { request: "" },
    { paper: uuid() },
    { inHouse: true },
    { requests: [] },
    { matters: [m, m] },
  ])
    assert.throws(() => check({ ...p, ...patch }));
  for (const patch of [
    { provision: "1.234" },
    { provision: "-1" },
    { provision: "0" },
    { treatment: "Contingent liability" },
    { assessment: "" },
  ] as Partial<Claim>[])
    assert.throws(() => check({ ...p, matters: [{ ...m, ...patch }] }));
  check({
    ...p,
    inHouse: true,
    requests: [r, { ...r, id: uuid(), route: "In-house" }],
  });
  assert.throws(
    () => check({ ...p, otherRisk: true, matters: [], requests: [] }),
    /external/,
  );
  const big = {
    ...p,
    matters: [
      m,
      { ...m, id: uuid(), risk: false, provision: "999999999999999.99" },
    ],
  };
  check(big);
  assert.equal(totalProvision(big), 100000000000432106n);
});
test("Counsel response, disagreements, alternative procedures and dates", async () => {
  const { p, r, check } = await scenario();
  const assess = (patch: Partial<Enquiry>) =>
    check({ ...p, requests: [{ ...r, ...patch }] });
  for (const patch of [
    { page: 3 },
    { doc: null },
    { doc: uuid() },
    { received: "2026-09-11" },
    { asAt: "2026-08-31" },
    { sent: "2026-08-31" },
    { outcome: "Pending" },
    { outcome: "Incomplete response" },
    { disagreement: disagreements[2] },
    { disagreement: disagreements[3] },
    { items: [uuid()] },
  ] as Partial<Enquiry>[])
    assert.throws(() => assess(patch));
  assess({ disagreement: disagreements[3], discussion: "Meeting requested" });
  const unanswered: Enquiry = {
    ...r,
    outcome: "Pending",
    doc: null,
    received: null,
    asAt: null,
    disagreement: disagreements[0],
  };
  assert.equal(requestStatus(unanswered, "2026-09-01"), "Outstanding");
  assert.equal(requestStatus(unanswered, "2026-09-02"), "Overdue");
  for (const outcome of [
    "Permission refused",
    "Communication prohibited",
    "Counsel declined",
    "No response after follow-up",
  ] as const) {
    const barrier = {
      ...unanswered,
      outcome,
      sent:
        outcome === "Permission refused" ||
        outcome === "Communication prohibited"
          ? null
          : r.sent,
    };
    assert.throws(() => assess(barrier), /alternative/);
    assess({ ...barrier, alternatives: "Inspected settlement" });
    if (outcome === "Communication prohibited") {
      const lateNotice = {
        ...barrier,
        sent: r.sent,
        alternatives:
          "Restriction notified after dispatch. Inspected settlement.",
      };
      assess(lateNotice);
      assert.throws(
        () => assess({ ...lateNotice, sent: "2026-09-11" }),
        /dispatch/,
      );
    }
  }
});
test("Insufficient evidence requires a modified opinion and exact dates", async () => {
  const { p, r, register, linked, work, check } = await scenario();
  const refs = new Map(work.map((v) => [v.id, v]));
  assert.equal(linked.payload.kind, "report");
  const insufficient: Claims = {
    ...p,
    requests: [
      {
        ...r,
        outcome: "Permission refused",
        sent: null,
        doc: null,
        received: null,
        asAt: null,
        disagreement: "Unassessed",
        result: "Insufficient evidence",
        alternatives: "No substitute evidence",
      },
    ],
  };
  check(insufficient);
  refs.set(register.id, { ...register, payload: insufficient });
  assert.throws(() => validateReport(linked, refs), /Insufficient/);
  for (const pervasive of [false, true])
    validateReport(
      {
        ...linked,
        payload: {
          ...linked.payload,
          matter: "Evidence limitation",
          pervasive,
          opinion: pervasive ? "Disclaimer" : "Qualified",
        },
      },
      refs,
    );
  refs.set(register.id, register);
  assert.throws(
    () =>
      validateReport(
        { ...linked, payload: { ...linked.payload, reportDate: "2026-09-09" } },
        refs,
      ),
    /Align/,
  );
});
test("Word enquiry includes only the intended counsel and selected management evaluations", async () => {
  const { p, m, r, register } = await scenario();
  const other = {
    ...m,
    id: uuid(),
    title: "Unrelated matter",
    management: "Other advice",
  };
  // Include the provision digits in a legitimate revision ID, as occurred on Windows.
  const revision = "51602a26-b538-4321-adbe-46ebe0fa19cc";
  const doc = await counselLetter(
    { ...p, matters: [m, other] },
    r,
    "Entity",
    revision,
  );
  const z = await JSZip.loadAsync(doc);
  const xml = await z.file("word/document.xml")!.async("text");
  assert.match(xml, /North &amp; Co/);
  assert.match(xml, /Costs &lt; 9000/);
  const reference = "Enquiry " + r.id + "    /    Revision " + revision;
  assert.ok(xml.includes(reference));
  assert.doesNotMatch(
    xml.replace(reference, ""),
    /Unrelated matter|Other advice|Internal assessment|Note 7|Under auditor control|4,?321/,
  );
  await assert.rejects(
    counselLetter(
      p,
      { ...r, outcome: "Communication prohibited" },
      "Entity",
      register.id,
    ),
  );
});
test("Linked ASA 502 requests bind the letter, workpaper and report to specific revisions", async () => {
  const f = await fixture();
  const { p, register, eng, work, linked, review } = await scenario(f);
  const rep = await representationFixture(f);
  const [reference, wording] = starters.find(([k]) => k === "ASA 502")!;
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
  validateClaims(assessment, refs);
  assert.throws(
    () =>
      validateClaims(
        { ...assessment, payload: { ...assessment.payload, letter: p.paper } },
        refs,
      ),
    /ASA 502/,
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
  assert.equal(readiness(await replay(log)).claims.status, "Reviewed");
  const revised = event(
    eng,
    letter.payload,
    letter.target,
    [letter.id],
    "Alex",
  );
  assert.equal(
    readiness([...log, revised, review(revised)]).claims.status,
    "Reassess",
  );
});
test("review, revised workpapers, offline revisions and exact report links survive restore", async () => {
  const { p, log, eng, review, register, work, paper, linked } =
    await scenario();
  const a = readiness(await replay(work));
  assert.equal(a.claims.status, "Reviewed");
  assert.equal(a.reporting.status, "Reviewed");
  assert.equal(readiness(work.slice(0, -2)).reporting.status, "Reassess");
  const revised = event(eng, paper.payload, paper.target, [paper.id], "Alex");
  const r = readiness([...work, revised, review(revised)]);
  assert.equal(r.claims.status, "Reassess");
  assert.equal(r.reporting.status, "Reassess");
  const other = event(eng, p, register.target, [], "Sam");
  assert.equal(readiness([...work, other]).claims.status, "Conflict");
  const merge = event(eng, p, register.target, [register.id, other.id], "Alex");
  await assert.rejects(replay([...work, other, merge]), /reconciled/);
  const merged = {
    ...merge,
    payload: { ...p, resolution: "Compared documents" },
  };
  assert.equal(
    readiness(await replay([...work, other, merged])).claims.status,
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
        payload: { ...linked.payload, claims: paper.id },
      } as Event,
    ]),
    /reference/,
  );
});

test("portable 1.16 index and downgrade protection", async () => {
  const { work, register } = await scenario();
  const z = await JSZip.loadAsync(await snapshot(work));
  assert.deepEqual(
    JSON.parse(await z.file("workpapers/claims.json")!.async("text")),
    [register.id],
  );
  const manifest = JSON.parse(await z.file("manifest.json")!.async("text"));
  assert.equal(manifest.version, "1.16");
  z.file("manifest.json", JSON.stringify({ ...manifest, version: "1.15" }));
  await assert.rejects(
    restore(
      new File(
        [await z.generateAsync({ type: "uint8array" })],
        "downgraded.audit",
      ),
    ),
    /1.16/,
  );
});
test(
  "firm server checks claims registers and enforces review roles",
  { timeout: 30000 },
  async () => {
    const { eng, log, register, p, review, linked } = await scenario();
    const users = ["preparer", "reviewer"].map((role, i) => ({
      name: i ? "Manager" : "Alex",
      role,
      token: uuid(),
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
            requests: p.requests.map((r) => ({ ...r, page: 9 })),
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
