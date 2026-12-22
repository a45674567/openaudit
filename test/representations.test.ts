import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import JSZip from "jszip";
import { event, uuid, type Event } from "../src/core.ts";
import { encode, hash } from "../src/bytes.ts";
import { readiness } from "../src/audit.ts";
import { fixture } from "./quality-fixture.ts";
import { restore, snapshot } from "../src/archive.ts";
import { validateReport } from "../src/reporting.ts";
import { managementLetter } from "../src/representation-letter.ts";
import {
  representationSchema,
  initialRepresentations,
  progress,
  disclaimer,
  integrity,
  forms,
  newClause,
  representationTarget,
  validateRepresentations,
  type Representations,
} from "../src/representations.ts";

async function scenario() {
  const f = await fixture();
  const { eng, paper, review, report } = f;
  const data = new TextEncoder().encode("%PDF-1.7\nSynthetic fixture");
  const pdf = event(
    eng,
    {
      kind: "doc",
      value: {
        data: encode(data),
        hash: await hash(data),
        name: "signed.pdf",
        engine: "test",
        supplier: "",
        invoice: "",
        date: "",
        currency: "",
        cents: 0,
        gst: "",
        abn: "",
        representationPages: 2,
      },
    },
    uuid(),
    [],
    "Alex",
  );
  const log = [...f.log, pdf];
  const p: Representations = {
    ...initialRepresentations(),
    ready: true,
    periodEnd: f.p.periodEnd,
    reportDate: f.p.reportDate,
    framework: f.p.framework,
    periods: "2026 and 2025",
    auditor: "A & B <Partners>",
    management: "Casey, Director",
    authority: "Competence checked",
    terms: "Matched",
    other: "Considered",
    sent: "2026-09-01",
    due: "2026-09-10",
    dispatch: "Sent by hand",
    integrity: integrity[1],
    reliability: "Internal assessment",
    timing: "Report date",
    implications: "No modification indicated",
    conclusion: "Agreed",
    paper: paper.id,
    sources: [
      {
        doc: pdf.id,
        form: forms[0],
        signed: "2026-09-10",
        received: "2026-09-10",
        signers: "Casey",
        basis: "Checked originals",
      },
    ],
  };
  p.clauses = p.clauses.map((c) => ({
    ...c,
    status: "Provided",
    doc: pdf.id,
    page: 2,
    assessment: "Corroborated",
  }));
  const register = event(eng, p, representationTarget(eng), [], "Alex");
  const linked = event(
    eng,
    { ...f.p, representations: register.id },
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
  const check = (v: Representations) =>
    validateRepresentations(
      { ...register, payload: representationSchema.parse(v) },
      new Map(log.map((e) => [e.id, e])),
    );
  return { ...f, log, p, pdf, register, linked, work, check };
}
const replay = async (events: Event[]) =>
  restore(new File([await snapshot(events)], "written.audit"));
test("representation dates, coverage, mandatory clauses, evidence and follow-up", async () => {
  const { p, check } = await scenario();
  check(p);
  assert.throws(() => check({ ...p, clauses: p.clauses.slice(1) }));
  assert.throws(
    () => check({ ...p, clauses: [...p.clauses].reverse() }),
    /core/,
  );
  assert.throws(() => check({ ...p, periods: "" }), /periods/);
  assert.throws(() => check({ ...p, paper: uuid() }), /workpaper/);
  assert.throws(
    () => check({ ...p, sources: [{ ...p.sources[0], signed: "2026-09-11" }] }),
    /dates/,
  );
  assert.throws(
    () =>
      check({ ...p, sources: [{ ...p.sources[0], received: "2026-09-11" }] }),
    /dates/,
  );
  assert.throws(
    () => check({ ...p, clauses: p.clauses.map((c) => ({ ...c, page: 3 })) }),
    /page/,
  );
  const statutory = { ...p, sources: [{ ...p.sources[0], form: forms[1] }] };
  check(statutory);
  assert.throws(
    () =>
      check({
        ...statutory,
        clauses: [...p.clauses, { ...p.clauses[0], reference: "ASA 550" }],
      }),
    /additional/,
  );
  const pending = {
    ...p,
    clauses: [...p.clauses, newClause("ASA 560", "Additional item")],
  };
  assert.equal(progress(pending, "2026-09-10"), "Outstanding");
  assert.equal(progress(pending, "2026-09-11"), "Overdue");
  assert.throws(() => check(pending), /pending/);
  pending.clauses[3].status = "Inconsistent";
  assert.throws(() => check(pending), /inconsistent/);
  pending.clauses[3].status = "Not provided";
  pending.clauses[3].assessment = "Documented refusal";
  assert.throws(() => check(pending), /discussion/);
  pending.followUp = "Discussed non-provision";
  check(pending);
  assert.equal(disclaimer(pending), false);
});
test("core refusal and integrity doubts require a disclaimer, not an unmodified draft", async () => {
  const { p, register, eng, linked, check, work } = await scenario();
  assert.equal(linked.payload.kind, "report");
  const refs = new Map(work.map((v) => [v.id, v]));
  const refusal: Representations = {
    ...p,
    followUp: "Management declined",
    sources: [],
    clauses: p.clauses.map((c) => ({
      ...c,
      status: "Not provided",
      doc: null,
    })),
  };
  for (const v of [refusal, { ...p, integrity: integrity[2] }]) {
    check(v);
    assert.equal(disclaimer(v), true);
    refs.set(register.id, { ...register, payload: v });
    assert.throws(() => validateReport(linked, refs), /disclaimer/);
    const modified = event(
      eng,
      {
        ...linked.payload,
        matter: "Evidence limitation",
        pervasive: true,
        opinion: "Disclaimer",
      },
      linked.target,
      linked.parents,
      "Alex",
    );
    validateReport(modified, refs);
  }
  refs.set(register.id, register);
  for (const patch of [
    { framework: "Other" },
    { periodEnd: "2026-05-31" },
    { reportDate: "2026-09-11" },
  ]) {
    const v = event(
      eng,
      { ...linked.payload, ...patch },
      linked.target,
      linked.parents,
      "Alex",
    );
    assert.throws(() => validateReport(v, refs), /Align/);
  }
});
test("review, earlier evidence, offline revisions and exact report links survive restore", async () => {
  const { p, log, eng, review, register, work, paper, linked } =
    await scenario();
  const a = readiness(await replay(work));
  assert.equal(a.representations.status, "Reviewed");
  assert.equal(a.reporting.status, "Reviewed");
  assert.equal(readiness(work.slice(0, -2)).reporting.status, "Reassess");
  const revised = event(eng, paper.payload, paper.target, [paper.id], "Alex");
  const r = readiness([...work, revised, review(revised)]);
  assert.equal(r.representations.status, "Reassess");
  assert.equal(r.reporting.status, "Reassess");
  const other = event(eng, p, register.target, [], "Sam");
  assert.equal(readiness([...work, other]).representations.status, "Conflict");
  const merge = event(eng, p, register.target, [register.id, other.id], "Alex");
  await assert.rejects(replay([...work, other, merge]), /reconciled/);
  const merged = {
    ...merge,
    payload: { ...p, resolution: "Compared documents" },
  };
  assert.equal(
    readiness(await replay([...work, other, merged])).representations.status,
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
        payload: { ...linked.payload, representations: paper.id },
      } as Event,
    ]),
    /reference/,
  );
});
test("editable Word draft escapes entities and keeps internal assessments and attachments private", async () => {
  const { p, register } = await scenario();
  const letter = await managementLetter(p, "X & Y", register.id);
  const zip = await JSZip.loadAsync(letter);
  const text = await zip.file("word/document.xml")!.async("text");
  assert.match(text, /A &amp; B &lt;Partners&gt;/);
  assert.match(text, /X &amp; Y/);
  assert.match(text, /recorded all transactions/);
  assert.doesNotMatch(
    text,
    /Internal assessment|Corroborated|Checked originals|signed.pdf/,
  );
  assert.equal(
    Object.keys(zip.files).filter((k) => k.endsWith(".pdf")).length,
    0,
  );
});
test(
  "firm server checks written representation evidence and enforces review roles",
  { timeout: 30000 },
  async () => {
    const { eng, log, register, p, review, linked } = await scenario();
    const users = ["preparer", "reviewer"].map((role, i) => ({
      name: i ? "Manager" : "Alex",
      role,
      token: uuid(),
      engagements: [eng],
    }));
    const port = String(56000 + Math.floor(Math.random() * 7000));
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
            clauses: p.clauses.map((c) => ({ ...c, page: 99 })),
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
