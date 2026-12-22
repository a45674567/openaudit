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
  initialServices,
  initialProcedures,
  newProvider,
  newComparison,
  registerTarget,
  variance,
  servicesSchema,
  proceduresSchema,
  coverageGap,
  type Services,
  type Procedures,
  type Provider,
  type Comparison,
} from "../src/procedures.ts";
import { encode, hash } from "../src/bytes.ts";
async function scenario() {
  const f = await fixture();
  const { eng, paper, review, report } = f;
  const data = new TextEncoder().encode("%PDF-1.7 synthetic");
  const pdf = event(
    eng,
    {
      kind: "doc",
      value: {
        name: "service.pdf",
        data: encode(data),
        hash: await hash(data),
        servicePages: 1,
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

  const provider: Provider = {
    ...newProvider(uuid()),
    provider: "Payroll",
    scope: "Wages",
    controls: "Approval",
    risks: "Accuracy",
    understanding: "Walkthrough",
    reportType: "Type 2",
    doc: pdf.id,
    start: "2025-07-01",
    end: "2026-06-30",
    issued: "2026-08-15",
    credentials: "Evaluated",
    coverage: "Full year",
    complementary: "Tested approvals",
    subservice: "None",
    testing: "No exceptions",
    route: "Type 2 report",
    response: "Recalculated payroll",
    enquiries: "None identified",
    evidence: "Sufficient",
    impact: "No change",
  };
  const comparison: Comparison = {
    ...newComparison(uuid()),
    purpose: "Overall review",
    performed: "2026-09-05",
    area: "Rent",
    suitability: "Predictable",
    reliability: "Contracts",
    basis: "Monthly rate",
    tolerance: "Below materiality",
    source: "GL",
    actual: "100.15",
    expected: "100.10",
    limit: "0.05",
    result: "Consistent",
  };
  const common = {
    periodEnd: f.p.periodEnd,
    reportDate: f.p.reportDate,
    ready: true,
    conclusion: "Agreed",
    paper: paper.id,
  };
  const p: Services = {
    ...initialServices(),
    ...common,
    periodStart: "2025-07-01",
    providers: [provider],
  };
  const q: Procedures = {
    ...initialProcedures(),
    ...common,
    comparisons: [comparison],
  };
  const register = event(eng, p, registerTarget(eng, p.kind), [], "Alex"),
    procedures = event(eng, q, registerTarget(eng, q.kind), [], "Alex");
  const linked = event(
    eng,
    { ...f.p, services: register.id, procedures: procedures.id },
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
    procedures,
    review(procedures),
    linked,
    review(linked),
  ];
  return {
    ...f,
    log,
    pdf,
    provider,
    comparison,
    p,
    q,
    register,
    procedures,
    linked,
    work,
  };
}
const replay = async (events: Event[]) =>
  restore(new File([await snapshot(events)], "procedures.audit"));

test("ASA 402 differentiates design and effectiveness, dates, gaps, and direct testing", async () => {
  const { p, provider: s } = await scenario();
  const check = (v: Partial<Provider>) =>
    servicesSchema.parse({ ...p, providers: [{ ...s, ...v }] });
  check({});
  assert.equal(coverageGap(p, s), "");
  assert.throws(() => check({ reportType: "Type 1", start: null }), /Type 2/);
  check({ reportType: "Type 1", start: null, route: "Direct tests" });
  check({
    ...newProvider(s.id),
    provider: "Storage",
    scope: "Archive",
    controls: "Checked",
    risks: "Access",
    understanding: "Visit",
    route: "No reliance",
    complementary: "None",
    subservice: "None",
    response: "Inspected",
    enquiries: "Done",
    evidence: "Sufficient",
    impact: "None",
  });
  for (const v of [
    { doc: null },
    { testing: "" },
    { subservice: "" },
    { complementary: "" },
    { credentials: "" },
    { enquiries: "" },
    { issued: "2026-10-01" },
    { start: "2026-07-01" },
    { start: "2025-08-01" },
    { end: "2026-05-31" },
    { evidence: "Pending" },
  ] as const)
    assert.throws(() => check(v));
  check({ end: "2026-05-31", bridge: "Retested June" });
  assert.throws(
    () =>
      check({ start: "2025-01-01", end: "2025-02-01", bridge: "No changes" }),
    /overlap/,
  );
  assert.throws(
    () => servicesSchema.parse({ ...p, providers: [s, s] }),
    /unique/,
  );
});

test("ASA 520 uses exact cents, flags inconsistencies inside tolerance and requires overall review", async () => {
  const { q, comparison: c } = await scenario();
  const check = (patch: Partial<Comparison>) =>
    proceduresSchema.safeParse({ ...q, comparisons: [{ ...c, ...patch }] })
      .success;
  assert.ok(check({}));
  assert.deepEqual(variance(c), {
    difference: "0.05",
    exceeded: false,
    investigate: false,
  });
  assert.equal(
    variance({ ...c, expected: "9007199254740992.05", actual: "-0.01" })
      ?.difference,
    "-9007199254740992.06",
  );
  assert.equal(variance({ ...c, actual: "100.04" })?.investigate, true);
  for (const v of [
    { actual: "100.16" },
    { inconsistent: true },
    { limit: "-0.01" },
    { limit: "1e3" },
    { expected: "100.001" },
    { purpose: "Substantive" },
    { performed: "2026-09-11" },
    { source: "" },
    { result: "" },
    { actual: "", enquiry: "test" },
  ] as const)
    assert.equal(check(v), false);
  assert.ok(
    check({
      inconsistent: true,
      enquiry: "Enquired",
      corroboration: "Inspected invoice",
    }),
  );
  assert.ok(
    check({
      purpose: "Both",
      actual: "-10",
      enquiry: "Asked",
      corroboration: "Confirmed",
    }),
  );
});

test("services and analytics pin revisions through review, reconciliation and reporting", async () => {
  const { work, eng, review, register, procedures, p, paper, linked, log } =
    await scenario();
  const a = readiness(await replay(work));
  assert.equal(a.services.status, "Reviewed");
  assert.equal(a.procedures.status, "Reviewed");
  assert.equal(a.reporting.status, "Reviewed");
  assert.equal(readiness(work.slice(0, -2)).reporting.status, "Reassess");
  const changed = event(eng, paper.payload, paper.target, [paper.id], "Alex");
  const stale = readiness([...work, changed, review(changed)]);
  assert.equal(stale.services.status, "Reassess");
  assert.equal(stale.procedures.status, "Reassess");
  assert.equal(stale.reporting.status, "Reassess");
  for (const v of [register, procedures]) {
    const other = event(eng, v.payload, v.target, [], "Sam");
    const merge = event(eng, v.payload, v.target, [v.id, other.id], "Alex");
    await assert.rejects(replay([...work, other, merge]), /reconciled/);
    await assert.rejects(replay([...log, v, review(v, " Ａlex ")]), /review/);
    await assert.rejects(replay([...log, { ...v, target: uuid() }]), /target/);
  }
  const byId = new Map(work.map((e) => [e.id, e]));
  assert.equal(linked.payload.kind, "report");
  assert.throws(
    () =>
      validateReport(
        { ...linked, payload: { ...linked.payload, procedures: register.id } },
        byId,
      ),
    /reference/,
  );
  assert.throws(
    () =>
      validateReport(
        { ...linked, payload: { ...linked.payload, reportDate: "2026-09-12" } },
        byId,
      ),
    /Align/,
  );
  byId.set(register.id, {
    ...register,
    payload: {
      ...p,
      providers: [{ ...p.providers[0], evidence: "Insufficient" }],
    },
  });
  assert.throws(() => validateReport(linked, byId), /limitation/);
});
test("format 1.20 preserves indexes, rejects reused evidence and downgrade", async () => {
  const { work, log, p, pdf, register, procedures } = await scenario();
  const z = await JSZip.loadAsync(await snapshot(work));
  for (const [path, id] of [
    ["planning/services.json", register.id],
    ["workpapers/analytical-procedures.json", procedures.id],
  ])
    assert.deepEqual(JSON.parse(await z.file(path)!.async("text")), [id]);
  const manifest = JSON.parse(await z.file("manifest.json")!.async("text"));
  assert.equal(manifest.version, "1.20");
  z.file("manifest.json", JSON.stringify({ ...manifest, version: "1.19" }));
  await assert.rejects(
    restore(
      new File(
        [await z.generateAsync({ type: "uint8array" })],
        "downgrade.audit",
      ),
    ),
    /1.20/,
  );
  assert.equal(pdf.payload.kind, "doc");
  await assert.rejects(
    replay([
      ...log.slice(0, -1),
      {
        ...pdf,
        payload: {
          kind: "doc",
          value: {
            ...pdf.payload.value,
            servicePages: undefined,
            annualPages: 1,
          },
        },
      },
      register,
    ]),
    /assurance report/,
  );
  await assert.rejects(
    replay([...log, { ...register, payload: { ...p, paper: pdf.id } }]),
    /workpaper/,
  );
});
test(
  "firm server checks service and procedure registers and enforces review roles",
  { timeout: 30000 },
  async () => {
    const { eng, log, register, procedures, report, p, review, linked } =
      await scenario();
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
            providers: p.providers.map((c) => ({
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
      assert.equal(await send(procedures, 1), 403);
      assert.equal(await send(procedures), 200);
      assert.equal(await send(review(procedures)), 200);
      assert.equal(await send(report), 200);
      assert.equal(await send(linked), 200);
    } finally {
      proc.kill();
    }
  },
);
