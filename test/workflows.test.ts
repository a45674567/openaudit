import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import Papa from "papaparse";
import Excel from "exceljs";
import { combineEntities } from "../src/organisation.ts";
import { runCycle } from "../src/cycle-map.ts";
import { inspectSchedule, loadSchedule } from "../src/specialist-tests.ts";
import { triage } from "../src/local-triage.ts";
import { prompts, disclosure, disclosureKey } from "../src/disclosures.ts";
import { digitalAccounts } from "../src/digital.ts";
import { draftAccounts } from "../src/accounts-pack.ts";
import { fixture } from "./quality-fixture.ts";
import { readiness } from "../src/audit.ts";
import { event, uuid } from "../src/core.ts";
import { paper } from "../src/pilot.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import {
  transcribeStatement,
  verifyLines,
  sourcesKey,
} from "../src/verification.ts";
import { checkOfficeExport, refreshOffice } from "../src/exchange.ts";
import { appendEntry, readJournal } from "../src/firm.ts";
import { capacity } from "../src/capacity.ts";
const csv = (name: string) =>
  Papa.parse<string[][][number]>(
    readFileSync("examples/" + name + ".csv", "utf8"),
    { skipEmptyLines: true },
  ).data;
test("two currencies, historical and current rates, cross-entity eliminations and reserve reconcile by period", () => {
  const rows = csv("components");
  const result = combineEntities(rows, "3999");
  assert.deepEqual(
    result.rows.map((r) => r.closing),
    ["359.00", "0.00", "-353.00", "0.00", "-6.00"],
  );
  assert.deepEqual(
    result.rows.map((r) => r.opening),
    ["280.00", "0.00", "-285.00", "0.00", "5.00"],
  );
  const sparse = rows.map((row) =>
    row.at(-1) === "" ? row.slice(0, -1) : row,
  );
  assert.deepEqual(combineEntities(sparse, "3999").rows, result.rows);
  assert.deepEqual(combineEntities(result.inputs, "3999"), result);
  assert.throws(() => combineEntities(rows, "1000"));
  assert.throws(
    () => combineEntities(rows.slice(0, -1), "3999"),
    /Unbalanced elimination/,
  );
  assert.throws(
    () =>
      combineEntities(
        rows.filter((_, i) => i !== 1),
        "3999",
      ),
    /Unbalanced source/,
  );
  assert.throws(() => combineEntities([...rows, rows[1]], "3999"), /duplicate/);
  rows[5][7] = "0.50";
  assert.throws(() => combineEntities(rows, "3999"), /inconsistent/);
});
test("nested casts check leaves once, bind source pages, detect omitted captions and reject cycles", () => {
  const pages = transcribeStatement(
    "1 | Item | Cash | 1 | 2\n1 | Total | Liquid | 0 | 2 | Cash\n2 | Item | Inventory | 4 | 3\n2 | Total | Assets | 4 | 5 | @Liquid+Inventory",
    2,
  );
  const scan = verifyLines(pages, [
    { caption: "Cash", current: "100", prior: "200" },
    { caption: "Inventory", current: "400", prior: "300" },
    { caption: "Other", current: "0", prior: "0" },
  ]);
  assert.deepEqual(scan.omitted, ["Other"]);
  assert.deepEqual(
    scan.findings.map((f) => [f.page, f.expected]),
    [
      [1, "1.00"],
      [2, "5.00"],
    ],
  );
  assert.throws(() => transcribeStatement("3 | Item | Cash | 1 | 0", 2));
  assert.throws(
    () => verifyLines([...pages, "Total|Bad|2|4|@Liquid+Cash"], []),
    /Repeated/,
  );
  assert.throws(
    () => verifyLines([...pages, "Total|Bad|2|4|@Bad"], []),
    /Circular/,
  );
});
test("digital two-year exercise and recorded disclosure scope follow the reporting revision", async () => {
  const { eng, log, report, review, p } = await fixture();
  log.push(report, review(report));
  const template = "Company · AASB 1060" as const;
  const a = draftAccounts(log, {
    template,
    policies: ["Basis", "Judgement", "Terms"],
    preparer: "Alex",
  });
  const digital = digitalAccounts(a, eng);
  assert.equal(digital.dictionary.length, a.facts.length);
  assert.equal(digital.instance.match(/<oa:Line/g)?.length, 2 * a.facts.length);
  assert.match(digital.instance, /2024-07-01/);
  assert.throws(() => digitalAccounts({ ...a, period: null }, eng));
  assert.throws(() => digitalAccounts(a, "<bad>"));
  const items = prompts(template).map((topic) => ({
    topic,
    status: "Included",
    reference: "p1",
  }));
  const data = disclosure.parse({
    template,
    items,
    preparer: "Alex",
    report: report.id,
  });
  assert.throws(() => disclosure.parse({ ...data, items: items.slice(1) }));
  const check = event(eng, paper("Disclosure", "Assess"), uuid(), [], "Alex");
  check.extensions = { [disclosureKey]: data, [sourcesKey]: a.source };
  log.push(check);
  validateWorkbenchLinks(log);
  assert.ok(!readiness(log).invalid.has(check.target));
  data.items[1].status = "Outstanding";
  assert.ok(readiness(log).invalid.has(check.target));
  data.items[1].status = "Included";
  log.push(event(eng, p, report.target, [report.id], "Alex"));
  assert.ok(readiness(log).invalid.has(check.target));
  data.report = uuid();
  assert.throws(() => validateWorkbenchLinks(log), /reporting source/);
});
test("independent workbook check rejects hidden source columns and revised amounts", async () => {
  const { log } = await fixture();
  const bytes = await refreshOffice(log);
  assert.equal(
    (await checkOfficeExport(new File([bytes], "test.xlsx"), log)).count,
    2,
  );
  const book = new Excel.Workbook();
  await book.xlsx.load(bytes);
  const ws = book.getWorksheet("Linked balances")!;
  ws.getColumn(8).hidden = true;
  const check = async () =>
    checkOfficeExport(
      new File([await book.xlsx.writeBuffer()], "test.xlsx"),
      log,
    );
  await assert.rejects(check, /stale/);
  ws.getColumn(8).hidden = false;
  ws.getCell("H2").value = "2.00";
  await assert.rejects(check, /stale/);
});
test("column mapping and case normalisation replay the same calculations as standard inputs", () => {
  const job = JSON.parse(readFileSync("examples/purchases.json", "utf8")),
    raw = csv("purchases"),
    base = runCycle(raw, job);
  const transformed = raw.map(([ref, party, stage, date, value, seq], i) =>
    i
      ? [
          party.toLowerCase(),
          ref,
          stage,
          date.split("-").reverse().join("/"),
          value,
          seq,
        ]
      : ["Supplier", "ID", "Type", "When", "Gross", "No"],
  );
  job.map = {
    columns: ["ID", "Supplier", "Type", "When", "Gross", "No"],
    date: "DMY",
    caseFold: true,
  };
  const replay = runCycle(transformed, job);
  assert.deepEqual(base.totals, replay.totals);
  assert.deepEqual(base.totals, {
    net: "240.00",
    open: "90.00",
    upper: 1,
    overdue: 1,
  });
  assert.equal(replay.parties[0].party, "SAMPLE A");
  job.map.columns[1] = "ID";
  assert.throws(() => runCycle(transformed, job));
});
test("scheduled local job refuses to overwrite a prior result", () => {
  const dir = mkdtempSync(join(tmpdir(), "oa-job-"));
  try {
    const out = join(dir, "test.json"),
      run = () =>
        spawnSync(process.execPath, [
          "analytics/cycle.mjs",
          "--job",
          "examples/purchases.json",
          "--input",
          "examples/purchases.csv",
          "-o",
          out,
        ]);
    assert.equal(run().status, 0);
    const data = readFileSync(out);
    assert.equal(JSON.parse(data.toString()).analysis.flagged, 1);
    assert.equal(run().status, 1);
    assert.deepEqual(data, readFileSync(out));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("reperformance separates minimums from equality, rounds once and records exact exceptions", () => {
  const { tests } = loadSchedule("SMSF", csv("specialist"));
  assert.deepEqual(
    tests.map((t) => [t.flagged, t.difference]),
    [
      [false, "0.00"],
      [true, "-500.00"],
    ],
  );
  const row = { reference: "A", quantity: "3", rate: "0.9", observed: "3" };
  assert.equal(inspectSchedule("Internal audit", [row])[0].expected, "3.00");
  assert.equal(
    inspectSchedule("Sustainability", [{ ...row, rate: "0.335" }])[0].expected,
    "1.01",
  );
  assert.ok(inspectSchedule("Agreed-upon procedures", [row])[0].flagged);
  assert.ok(inspectSchedule("Review engagement", [row])[0].flagged);
  assert.throws(() =>
    inspectSchedule("Internal audit", [{ ...row, observed: "4" }]),
  );
  assert.throws(() => inspectSchedule("SMSF", [row, row]));
});
test("firm policy ceiling prevents proceeding beyond rotation limit, keeps pending decisions", () => {
  const log = readJournal(
    JSON.parse(readFileSync("examples/firm.json", "utf8")).entries,
  );
  const system = log[0];
  assert.ok(system.data.kind === "System");
  const id = uuid(),
    d = {
      kind: "Assignment",
      reference: "Training",
      person: system.data.personnel.split("\n")[0],
      start: "2027-01-01",
      end: "2027-02-01",
      budget: "2",
      actual: "1",
      rate: "50",
      tenure: "6",
      limit: "5",
      decision: "Proceed",
      competence: "Checked",
      conflictCheck: "Review",
    };
  const add = () =>
    appendEntry(log, {
      id,
      target: id,
      at: new Date().toISOString(),
      date: "2026-12-01",
      by: "A",
      parents: [],
      system: system.id,
      change: "",
      data: d,
    });
  assert.throws(add, /rotation/);
  d.decision = "Pending";
  log.push(add());
  assert.equal(capacity(log).rows[0].rotation, "Beyond limit");
});
test("offline suggestions require a loaded local model and a verbatim citation", async () => {
  const quote = "Synthetic invoice INV-001 example",
    calls: string[] = [];
  let remote = true,
    excerpt = "invalid text";
  const request = async (url: string, init: RequestInit) => {
    calls.push(url);
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    if (url.endsWith("ps"))
      return Response.json({
        models: [
          {
            name: "tiny",
            size: 256,
            remote_host: remote ? "remote" : undefined,
          },
        ],
      });
    return Response.json({
      response: JSON.stringify({ type: "invoice", excerpt }),
    });
  };
  await assert.rejects(triage("tiny", quote, request), /offline runtime/);
  assert.equal(calls.length, 1);
  remote = false;
  await assert.rejects(triage("tiny", quote, request), /citation/);
  excerpt = "invoice INV-001";
  assert.equal((await triage("tiny", quote, request)).type, "invoice");
  assert.ok(calls.every((u) => u.startsWith("http://127.0.0.1:11434/api/")));
});
