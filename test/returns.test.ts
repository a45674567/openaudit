import { event, uuid } from "../src/core.ts";
import { paper } from "../src/pilot.ts";
import { sourcesKey } from "../src/verification.ts";
import { returnedKey, retest, type ReturnRecord } from "../src/returned.ts";
import { readiness } from "../src/audit.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import Excel from "exceljs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./quality-fixture.ts";
import {
  accountBasis,
  newPreparation,
  savePreparation,
  draftAccounts,
} from "../src/accounts-pack.ts";
import { accountsBook } from "../src/accounts-export.ts";
import {
  checkReturn,
  compareAccounts,
  markReturn,
} from "../src/accounts-check.ts";

async function sample() {
  const { log, report, review } = await fixture();
  const events = [...log, report, review(report)],
    basis = accountBasis(events);
  const prep = newPreparation(basis, "Charity", "Alex");
  prep.policies = ["Basis", "Reserves", "Commitments"];
  const d = draftAccounts(events, prep),
    book = accountsBook(d);
  const file = async () =>
    new File([await book.xlsx.writeBuffer()], "Return.xlsx");
  const baseline = new File([savePreparation(basis, prep)], "Preparation.json");
  const check = async () =>
    (await checkReturn(events, baseline, await file(), "Sid")).record;
  const line = (label: string, col = "E") =>
    book
      .getWorksheet("Statements")!
      .getCell(col + (d.facts.find((f) => f.label === label)!.line + 1));
  return { events, d, book, check, line };
}
test("recalculate both periods from plain workbook values independently of the reviewed amounts", async () => {
  const { line, check } = await sample();
  assert.deepEqual((await check()).findings, []);
  line("Cash").value = "9007199254740993.01";
  line("Total equity", "F").value = "1.01";
  line("Net movement in cash").value = -0.02;
  const { findings } = await check();
  const tie = (key: string, label: string) =>
    findings.find((f) => f.check === key && f.label === label)?.expected;
  assert.equal(tie("Cast", "Current · Total assets"), "9007199254740993.01");
  assert.equal(
    tie("Cash tie", "Current · Closing cash"),
    "9007199254740993.01",
  );
  assert.equal(tie("Prior closing tie", "Opening equity"), "1.01");
  assert.equal(tie("Equity tie", "Prior · Closing equity"), "1.01");
  assert.equal(tie("Cast", "Current · Closing cash"), "0.98");
});
test("note ties, ledger movements, links and policies are checked even with unchanged statement amounts", async () => {
  const { book, check, line } = await sample();
  book.getWorksheet("Notes")!.getCell("D2").value = "0.99";
  book.getWorksheet("Accounts")!.getCell("H2").value = "0.90";
  book.getWorksheet("Policies")!.getCell("C2").value = "Changed";
  line("Cash", "D").value = 1;
  const { findings } = await check();
  for (const rule of [
    "Current account sum",
    "Note movement",
    "Current note tie",
    "Account movement",
    "Prior account sum",
  ])
    assert.ok(
      findings.some((f) => f.check === rule),
      rule,
    );
  assert.ok(
    findings.some((f) => f.cell === "Policies!C2" && f.expected === "Basis"),
  );
  assert.ok(
    findings.some(
      (f) => f.cell.endsWith(line("Cash", "D").address) && f.expected === "2",
    ),
  );
});
test("wrong baseline, formulas, hidden rows, ambiguous cents and unexpected sheets stop comparison", async () => {
  const { book, d, line } = await sample();
  function run() {
    return compareAccounts(d, book);
  }
  const s = book.getWorksheet("Sources")!,
    ref = s.getCell("B7");
  ref.value = "stale";
  assert.throws(run, /reporting source/);
  ref.value = d.report;
  s.getRow(1).hidden = true;
  assert.throws(run, /Unhide/);
  s.getRow(1).hidden = false;
  line("Cash").value = { formula: "1+1", result: 1 };
  assert.throws(run, /plain values/);
  for (const bad of ["", null, "1.001", "1e0", 1e15]) {
    line("Cash").value = bad;
    assert.throws(run, /plain AUD/);
  }
  line("Cash").value = "1.00";
  book.addWorksheet("Other");
  assert.throws(run, /five original/);
});

test("retests preserve unchanged responses only and never count a change of baseline as correction", async () => {
  const { events, book, d, check } = await sample();
  const policy = book.getWorksheet("Policies")!.getCell("C2");
  const original = await check();
  policy.value = "=literal";
  const first = await check();
  function revision(data: ReturnRecord, prior?: ReturnType<typeof event>) {
    const v = event(
      d.engagement,
      paper("Returned accounts", "Compare"),
      prior?.target,
      prior ? [prior.id] : [],
      "Sid",
    );
    v.extensions = { [sourcesKey]: d.source, [returnedKey]: data };
    return v;
  }
  const open = revision(first);
  validateWorkbenchLinks([...events, open]);
  assert.ok(readiness([...events, open]).invalid.has(open.target));
  const explained = structuredClone(first);
  explained.findings[0].explanation = "Inspected revised wording";
  const a = revision(explained);
  assert.ok(!readiness([...events, a]).invalid.has(a.target));
  const marked = new Excel.Workbook();
  await marked.xlsx.load(await markReturn(d, book, explained));
  assert.equal(
    marked.getWorksheet("Policies")!.getCell("C2").value,
    "=literal",
  );
  assert.equal(
    marked.getWorksheet("Exceptions")!.getCell("A2").value,
    "Explained",
  );
  assert.equal(
    retest(first, a).findings[0].explanation,
    "Inspected revised wording",
  );
  policy.value = "Another change";
  assert.equal(retest(await check(), a).findings[0].explanation, "");
  const after = retest(original, a);
  assert.equal(after.cleared.length, 1);
  const b = revision(after, a);
  validateWorkbenchLinks([...events, a, b]);
  const wrong = revision({ ...after, cleared: [] }, a);
  assert.throws(() => validateWorkbenchLinks([...events, a, wrong]), /history/);
  const reset = retest({ ...original, preparation: "0".repeat(64) }, a);
  assert.ok(reset.restart);
  assert.equal(reset.cleared.length, 0);
  const foreign = revision({ ...original, report: uuid() });
  assert.throws(
    () => validateWorkbenchLinks([...events, foreign]),
    /reporting source/,
  );
  const source = events.find((e) => e.id === d.report)!;
  const changed = event(
    d.engagement,
    source.payload,
    source.target,
    [source.id],
    "Alex",
  );
  assert.ok(readiness([...events, a, changed]).invalid.has(a.target));
});

test("replica ordering does not create false changes or mask altered source approvals", async () => {
  const { book, d } = await sample();
  const sheet = book.getWorksheet("Sources")!;
  const last = sheet.getCell("B" + sheet.rowCount),
    previous = sheet.getCell("B" + (sheet.rowCount - 1));
  assert.ok(d.reviewers.length >= 2);
  [last.value, previous.value] = [previous.value, last.value];
  assert.deepEqual(compareAccounts(d, book).findings, []);
  previous.value = last.value;
  assert.equal(compareAccounts(d, book).findings.length, 1);
});
