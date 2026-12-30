import { test } from "node:test";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { fixture } from "./quality-fixture.ts";
import {
  accountBasis,
  draftAccounts,
  newPreparation,
  readPreparation,
  savePreparation,
  frameworks,
} from "../src/accounts-pack.ts";
import { accountsWorkbook, accountsWord } from "../src/accounts-export.ts";
import { uuid } from "../src/core.ts";

async function source() {
  const { log, report, review } = await fixture();
  const events = [...log, report, review(report)];
  const basis = accountBasis(events);
  const draft = newPreparation(basis, "Charity", "Preparer");
  return { events, basis, draft, log };
}

test("unfinished preparation resumes against exactly one engagement and reviewed source", async () => {
  const { basis, draft, log, events } = await source();
  assert.throws(() => accountBasis(log), /independent review/);
  const history = JSON.stringify(events);
  draft.policies[0] = "Charity basis";
  draft.notes[0].text = "Unrestricted funds";
  draft.notes[0].policy = 2;
  const file = new File([savePreparation(basis, draft)], "preparation.json");
  assert.deepEqual(await readPreparation(basis, file), draft);
  assert.throws(() => draftAccounts(events, draft));
  for (const field of ["engagement", "report", "sourceHash", "period"] as const)
    await assert.rejects(readPreparation({ ...basis, [field]: uuid() }, file));
  await assert.rejects(
    readPreparation({ ...basis, source: [...basis.source, uuid()] }, file),
  );
  const bad = [
    { ...draft, notes: [draft.notes[0], draft.notes[0]] },
    { ...draft, notes: draft.notes.slice(1) },
    { ...draft, notes: draft.notes.toReversed() },
    { ...draft, template: "Unknown" },
    { ...draft, facts: [] },
    { ...draft, notes: [{ ...draft.notes[0], policy: 4 }, draft.notes[1]] },
  ];
  for (const value of bad)
    await assert.rejects(
      readPreparation(basis, new File([JSON.stringify(value)], "fake.json")),
    );
  assert.equal(history, JSON.stringify(events));
});
test("notes use presentation signs and exact account balances, preserving source cents", async () => {
  const { events, basis } = await source();
  for (const template of Object.keys(
    frameworks,
  ) as (keyof typeof frameworks)[]) {
    const draft = newPreparation(basis, template, "Alex");
    draft.policies = ["Basis", "Reserves", "Management"];
    draft.notes[0].text = "Capital introduced";
    draft.notes[0].policy = 2;
    const out = draftAccounts(events, draft);
    assert.deepEqual(
      out.notes.map((n) => n.caption),
      ["Equity", "Cash"],
    );
    assert.equal(out.notes[0].accounts[0].closing, "-100");
    assert.equal(out.notes[0].accounts[0].presented.current, "1.00");
    assert.equal(out.notes[0].accounts[0].presented.prior, "1.00");
    assert.equal(out.notes[0].movement, "0.00");
    assert.equal(out.notes[0].policy, 2);
    assert.equal(out.notes[0].text, "Capital introduced");
    assert.equal(out.facts.find((v) => v.label === "Equity")?.note, 1);
    assert.equal(out.facts.find((v) => v.label === "Cash")?.note, 2);
    assert.equal(out.facts.filter((v) => v.note !== null).length, 2);
    assert.equal(out.facts.find((v) => v.label === "Closing cash")?.note, null);
    assert.throws(() => draftAccounts(events, { ...draft, report: uuid() }));
  }
});
test("draft exports carry text, note numbers, statement totals and no active spreadsheet formulas", async () => {
  const { events, draft } = await source();
  draft.policies = ["Basis", "Policies", "Other"];
  draft.notes[0].text = "=1+2 & <example>";
  draft.notes[0].policy = 1;
  const out = draftAccounts(events, draft);
  const zip = await JSZip.loadAsync(await accountsWord(out));
  const xml = await zip.file("word/document.xml")!.async("string");
  assert.match(xml, /&amp; &lt;example&gt;/);
  assert.match(xml, /Note 1/);
  assert.match(xml, /w:tbl/);
  assert.doesNotMatch(xml, /w:instr|TargetMode="External"/);
  const book = new Excel.Workbook();
  await book.xlsx.load(await accountsWorkbook(out));
  assert.deepEqual(
    book.worksheets.map((s) => s.name),
    ["Statements", "Policies", "Notes", "Accounts", "Sources"],
  );
  assert.equal(
    book.getWorksheet("Notes")!.getCell("I2").value,
    draft.notes[0].text,
  );
  assert.equal(book.getWorksheet("Accounts")!.getCell("G2").value, "1.00");
  for (const sheet of book.worksheets)
    sheet.eachRow((row) =>
      row.eachCell((c) => assert.notEqual(c.type, Excel.ValueType.Formula)),
    );
});

test("a contra account beyond safe integer precision reconciles and calculated captions never borrow its note", async () => {
  const { events } = await source();
  const trial = events.find((e) => e.payload.kind === "balance")!.payload;
  const lead = events.find((e) => e.payload.kind === "lead")!.payload;
  const report = events.find((e) => e.payload.kind === "report")!.payload;
  if (
    trial.kind !== "balance" ||
    lead.kind !== "lead" ||
    report.kind !== "report"
  )
    throw Error();
  const gross = "900719925474099201",
    contra = "900719925474099101";
  trial.trial[1].closing = "-" + gross;
  trial.movements[1].credit = gross;
  trial.trial.push({ account: "0001", opening: "0", closing: contra });
  trial.movements.push({ account: "0001", debit: contra, credit: "0" });
  lead.lines[1].caption = "Total equity";
  lead.lines.push({ account: "0001", caption: "Total equity", prior: "0" });
  report.mapping[0].caption = "Total equity";
  const result = accountBasis(events);
  assert.deepEqual(
    result.facts.filter((f) => f.label === "Total equity").map((f) => f.note),
    [1, null],
  );
  const n = result.notes[0];
  assert.equal(n.current, "1.00");
  assert.deepEqual(
    n.accounts.map((a) => a.presented.current),
    ["9007199254740992.01", "-9007199254740991.01"],
  );
  assert.equal(n.accounts[1].account, "0001");
});
