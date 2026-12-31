import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { fixture } from "./quality-fixture.ts";
import {
  accountBasis,
  draftAccounts,
  newPreparation,
  savePreparation,
  frameworks,
} from "../src/accounts-pack.ts";
import {
  accountsBook,
  accountsWorkbook,
  accountsWord,
} from "../src/accounts-export.ts";
import { checkDraftFiles, checkCopies } from "../src/export-check.ts";
import { hash } from "../src/bytes.ts";

async function example(template: keyof typeof frameworks = "Charity") {
  const { log, report, review } = await fixture();
  const events = [...log, report, review(report)];
  const basis = accountBasis(events);
  const draft = newPreparation(basis, template, "Preparer");
  draft.policies = ["Basis", "Capital & reserves", "Other"];
  draft.notes[0].text = "Capital <issued>\n& retained";
  draft.notes[0].policy = 2;
  const d = draftAccounts(events, draft);
  const files = {
    "Preparation.json": savePreparation(basis, draft),
    "facts.json": new TextEncoder().encode(JSON.stringify(d)),
    "Draft accounts.xlsx": await accountsWorkbook(d),
    "Draft accounts.docx": await accountsWord(d),
  };
  return { events, d, files };
}

test("all templates round trip both periods, note links and literal multiline wording before download", async () => {
  for (const template of Object.keys(
    frameworks,
  ) as (keyof typeof frameworks)[]) {
    const { events, d, files } = await example(template);
    const receipt = await checkDraftFiles(events, d, files);
    assert.equal(receipt.report, d.report);
    assert.equal(receipt.notes, 2);
    assert.equal(receipt.lines, d.facts.length);
    for (const [name, data] of Object.entries(files))
      assert.equal(receipt.files[name], await hash(data));
  }
});

test("reject a missing Word note, wrong policy, shifted amount, changed source or extra paragraph", async () => {
  const { events, d, files } = await example();
  const key = "Draft accounts.docx";
  const doc = await JSZip.loadAsync(files[key]);
  const xml = await doc.file("word/document.xml")!.async("string");
  for (const [from, to] of [
    ["Note 1 · Equity", "Note 2 · Equity"],
    ["Policy 2 · ", "Policy 1 · "],
    ["Capital &lt;issued&gt;", "Changed"],
    [">1.00<", ">1.01<"],
    [d.report, "Other revision"],
    ["</w:body>", "<w:p/></w:body>"],
  ]) {
    const changed = xml.replace(from, to);
    assert.ok(xml !== changed, from);
    doc.file("word/document.xml", changed);
    await assert.rejects(
      checkDraftFiles(events, d, {
        ...files,
        [key]: await doc.generateAsync({ type: "uint8array" }),
      }),
      /Word/,
    );
  }
});

test("reject altered facts, earlier wording and an incorrect spreadsheet note link", async () => {
  const { events, d, files } = await example();
  for (const key of ["Preparation.json", "facts.json"] as const) {
    const text = new TextDecoder()
      .decode(files[key])
      .replace("Capital <issued>", "Changed");
    await assert.rejects(
      checkDraftFiles(events, d, {
        ...files,
        [key]: new TextEncoder().encode(text),
      }),
      /JSON/,
    );
  }
  const book = accountsBook(d);
  book.getWorksheet("Notes")!.getCell("H2").value = 1;
  await assert.rejects(
    checkDraftFiles(events, d, {
      ...files,
      "Draft accounts.xlsx": new Uint8Array(await book.xlsx.writeBuffer()),
    }),
    /Notes!H2/,
  );
});

test("copy checks require a complete unique set for the reviewed revision and detect arbitrary byte changes without opening Office files", async () => {
  const { events, d, files } = await example();
  const receipt = await checkDraftFiles(events, d, files);
  const directory = Object.entries(files).map(
    ([name, bytes]) => new File([bytes], name),
  );
  const original = new File([JSON.stringify(receipt)], "Draft checks.json");
  const copies = [original, ...directory];
  assert.deepEqual(await checkCopies(d.report, copies.toReversed()), []);
  await assert.rejects(checkCopies("other", copies), /reporting revision/);
  await assert.rejects(checkCopies(d.report, copies.slice(1)), /exactly/);
  await assert.rejects(
    checkCopies(d.report, [...copies, directory[0]]),
    /exactly/,
  );
  await assert.rejects(
    checkCopies(d.report, [original, ...directory.slice(1), directory[1]]),
    /exactly/,
  );
  const other = new File(
    [JSON.stringify({ ...receipt, files: {} })],
    original.name,
  );
  await assert.rejects(checkCopies(d.report, [other, ...directory]), /receipt/);
  const edited = directory.map((f) =>
    f.name.startsWith("Draft") ? new File(["arbitrary bytes"], f.name) : f,
  );
  assert.deepEqual(
    (await checkCopies(d.report, [original, ...edited])).sort(),
    ["Draft accounts.docx", "Draft accounts.xlsx"],
  );
});
