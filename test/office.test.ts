import test from "node:test";
import assert from "node:assert/strict";
import Excel from "exceljs";
import { fixture } from "./quality-fixture.ts";
import { event, uuid, type Event } from "../src/core.ts";
import { checkOfficeExport, readWorkbook } from "../src/exchange.ts";
import { reviewWorkbook, inspectReview } from "../src/balance-review.ts";

async function setup() {
  const { log, eng, review, lead } = await fixture();
  const bytes = await reviewWorkbook(log, lead.id);
  const book = new Excel.Workbook();
  await book.xlsx.load(bytes);
  const ws = book.getWorksheet("Balance review")!;
  ws.getCell("E2").value = "Check the June reconciliation";
  if (lead.payload.kind !== "lead") throw Error();
  const revised = event(
    eng,
    {
      ...lead.payload,
      threshold: "200",
      lines: lead.payload.lines.map((l, i) => ({
        ...l,
        prior: i ? "-60" : "60",
      })),
    },
    lead.target,
    [lead.id],
    "Alex",
  );
  const next = [...log, revised, review(revised)];
  return { log, book, ws, lead, revised, next, bytes };
}
const file = async (book: Excel.Workbook) =>
  new File([await book.xlsx.writeBuffer()], "Review.xlsx");

test("refresh a verified historical schedule once, preserve local notes and reject stale validation", async () => {
  const { book, log, next, lead, revised } = await setup();
  assert.equal((await checkOfficeExport(await file(book), log)).count, 2);
  await assert.rejects(checkOfficeExport(await file(book), next), /stale/i);
  const { book: loaded } = await readWorkbook(await file(book));
  const preview = inspectReview(loaded, next);
  assert.equal(preview.stale, true);
  assert.equal(preview.changes.length, 2);
  assert.equal(preview.changes[0].before[8], "1.00");
  assert.equal(preview.changes[0].after[8], "0.60");
  const fresh = await reviewWorkbook(next, revised.id, preview);
  const refreshed = new Excel.Workbook();
  await refreshed.xlsx.load(fresh);
  assert.equal(
    refreshed.getWorksheet("Balance review")!.getCell("E2").value,
    "Check the June reconciliation",
  );
  assert.equal(
    refreshed.getWorksheet("Balance review")!.getCell("G2").value,
    book.getWorksheet("Linked balances")!.getCell("K2").value,
  );
  assert.equal(inspectReview(refreshed, next).stale, false);
  assert.throws(() => inspectReview(refreshed, log), /unreviewed/);
  assert.equal((await checkOfficeExport(await file(refreshed), next)).count, 2);
  await assert.rejects(
    reviewWorkbook(next, revised.id, inspectReview(refreshed, next)),
    /current/,
  );
  await assert.rejects(reviewWorkbook(log, lead.id, preview), /changed/);
  assert.throws(() => inspectReview(book, next.slice(0, -1)), /reviewed/);
});
test("stale workbooks must reproduce every row and formula before carrying notes", async () => {
  const { book, next, bytes } = await setup();
  for (const mutate of [
    (a: Excel.Worksheet) =>
      (a.getCell("C2").value = { formula: "1", result: "1.00" }),
    (a: Excel.Worksheet) =>
      (a.getCell("E2").value = { formula: "1", result: "Note" }),
    (a: Excel.Worksheet) => (a.getCell("E2").value = " =1+1"),
    (a: Excel.Worksheet) =>
      (a.getCell("C2").value = {
        formula: "'Linked balances'!H2",
        result: "999.00",
      }),
    (a: Excel.Worksheet) => (a.getCell("E2").value = "x".repeat(2001)),
    (a: Excel.Worksheet) => (a.getCell("F2").value = uuid()),
    (a: Excel.Worksheet) => (a.getRow(3).hidden = true),
    (a: Excel.Worksheet) => (a.getCell("G3").value = "unknown"),
    (_a: Excel.Worksheet, b: Excel.Worksheet) =>
      (b.getCell("H2").value = "200.00"),
    (_a: Excel.Worksheet, b: Excel.Worksheet) => (b.getCell("D3").value = "A"),
    (_a: Excel.Worksheet, b: Excel.Worksheet) =>
      (b.getCell("K2").value = "wrong"),
    (_a: Excel.Worksheet, b: Excel.Worksheet) => (b.getColumn(8).hidden = true),
  ]) {
    const copy = new Excel.Workbook();
    await copy.xlsx.load(bytes);
    mutate(
      copy.getWorksheet("Balance review")!,
      copy.getWorksheet("Linked balances")!,
    );
    assert.throws(() => inspectReview(copy, next));
  }
  book.addWorksheet("User work");
  assert.throws(() => inspectReview(book, next));
});
test("review files cannot move between engagements or refresh a competing branch", async () => {
  const { book, log, next, revised, lead } = await setup();
  const unrelated = await fixture();
  assert.throws(() => inspectReview(book, unrelated.log));
  function makeBranch(): Event {
    return event(lead.eng, revised.payload, lead.target, [], "Alex");
  }
  const other = makeBranch();
  const r = next.at(-1)!;
  if (r.payload.kind !== "review") throw Error();
  const reviewed = event(
    lead.eng,
    { ...r.payload, revision: other.id },
    other.target,
    [],
    "Manager",
  );
  assert.throws(() => inspectReview(book, [...log, other, reviewed]));
});

test("validation does not treat a renamed review as a plain balance export", async () => {
  const { book, ws, log } = await setup();
  ws.name = "Renamed";
  ws.getCell("C2").value = "1234.00";
  await assert.rejects(
    checkOfficeExport(await file(book), log),
    /original balance review/,
  );
});
