import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fixture } from "./quality-fixture.ts";
import { accountBasis } from "../src/accounts-pack.ts";
import { snapshot } from "../src/archive.ts";
import { continuityRows, priorComparison } from "../src/continuity.ts";
import { tableFromArrays, tableToIPC } from "apache-arrow";
import { createRequire } from "node:module";
import { encode, hash } from "../src/bytes.ts";
import { uuid } from "../src/core.ts";

// Give both example archives a real, readable synthetic ledger attachment.
const parquet = createRequire(import.meta.url)("parquet-wasm");
async function period(year: number, adjusted = false) {
  const { root, log, report, review, lead } = await fixture();
  if (root.payload.kind !== "eng") throw Error();
  root.payload.period = String(year);
  if (report.payload.kind !== "report") throw Error();
  const p = report.payload;
  p.periodEnd = year + "-06-30";
  p.reportDate = year + "-09-10";
  if (adjusted) {
    if (lead.payload.kind !== "lead") throw Error();
    lead.payload.lines[0].prior = "101";
    lead.payload.lines[1].prior = "-101";
    lead.payload.notes = lead.payload.lines.map(({ caption }) => ({
      caption,
      explanation:
        "One-cent difference in the opening comparative for this training exercise.",
      papers: [],
    }));
    p.prior.openingCash = p.prior.openingEquity = "101";
    p.current.financing = p.current.owners = "-1";
  }
  const entry = log.find((e) => e.payload.kind === "ledger")!.payload;
  const trial = log.find((e) => e.payload.kind === "balance")!.payload;
  if (entry.kind !== "ledger" || trial.kind !== "balance") throw Error();
  const codes = ["A", "B"],
    date = p.periodEnd!;
  const table = tableFromArrays({
    record: new BigInt64Array([1n, 2n]),
    journal: ["J1", "J1"],
    account: codes,
    posting_date: [date, date],
    debit: ["1", "0"],
    credit: ["0", "1"],
    entered_by: ["Test", "Test"],
    entry_type: ["manual", "manual"],
  });
  const bytes = parquet.writeParquet(
    parquet.Table.fromIPCStream(tableToIPC(table, "stream")),
  );
  entry.hash = trial.ledgerHash = await hash(bytes);
  entry.data = encode(bytes);
  const digest = (s: string) => hash(new TextEncoder().encode(s));
  entry.sourceHash = await digest(
    "journal,account,posting_date,debit,credit,entered_by,entry_type\nJ1,A," +
      date +
      ",1,0,Test,manual\nJ1,B," +
      date +
      ",0,1,Test,manual\n",
  );
  trial.sourceHash = await digest("account,opening,closing\nA,0,1\nB,0,-1\n");
  log.push(report, review(report));
  return { root, log, basis: accountBasis(log) };
}
async function priorFile(
  previous: Awaited<ReturnType<typeof period>>,
  verified = true,
) {
  return new File([await snapshot(previous.log, verified)], "prior.audit");
}
test("two independent reviewed snapshots compare by caption and account without modifying the current period", async () => {
  const prior = await period(2025),
    current = await period(2026);
  const copy = structuredClone(current.log);
  const file = await priorFile(prior);
  const result = await priorComparison(current.log, file);
  assert.equal(result.exceptions, 0);
  assert.equal(result.link, "Entity name only");
  assert.equal(
    result.fileHash,
    await hash(new Uint8Array(await file.arrayBuffer())),
  );
  assert.equal(result.prior.report, prior.basis.report);
  assert.equal(result.current.report, current.basis.report);
  assert.equal(result.rows.length, prior.basis.facts.length + 2);
  assert.deepEqual(current.log, copy);
  const links = {
    "org.openaudit.rollover": { engagement: prior.root.eng, period: "2025" },
    "org.openaudit.prior-source": prior.basis.source,
  };
  current.root.extensions = links;
  assert.equal(
    (await priorComparison(current.log, file)).link,
    "Rollover and financial revisions",
  );
  links["org.openaudit.prior-source"] = [uuid(), uuid()];
  await assert.rejects(
    priorComparison(current.log, file),
    /financial revisions/,
  );
  links["org.openaudit.rollover"].engagement = uuid();
  await assert.rejects(priorComparison(current.log, file), /rollover/);
});
test("wrong years, identities, unreviewed or unverified archives and a comparison with itself are refused", async () => {
  const prior = await period(2025),
    current = await period(2026);
  await assert.rejects(
    priorComparison(current.log, await priorFile(current)),
    /different engagement/,
  );
  await assert.rejects(
    priorComparison(current.log, await priorFile(await period(2024))),
    /annual/,
  );
  await assert.rejects(
    priorComparison(current.log, await priorFile(prior, false)),
    /2.0/,
  );
  if (prior.root.payload.kind !== "eng") throw Error();
  prior.root.payload.name = "Other entity";
  await assert.rejects(
    priorComparison(current.log, await priorFile(prior)),
    /entity/,
  );
  prior.root.payload.name = "Example";
  prior.log.pop();
  await assert.rejects(
    priorComparison(current.log, await priorFile(prior)),
    /review/,
  );
  await assert.rejects(
    priorComparison(current.log, new File(["not a zip"], "bad.audit")),
  );
});
test("order is irrelevant, omitted amounts stay missing and account reclassifications survive offsetting movements", async () => {
  const prior = (await period(2025)).basis,
    current = (await period(2026)).basis;
  prior.facts.reverse();
  assert.ok(continuityRows(current, prior).every((r) => r.status === "Agreed"));
  const old = prior.facts[0],
    now = current.facts.find(
      (f) =>
        f.label === old.label &&
        f.statement === old.statement &&
        f.total === old.total,
    )!;
  old.current = "90071992547409.92";
  now.prior = "90071992547409.93";
  assert.equal(
    continuityRows(current, prior).find((r) => r.status === "Amount changed")
      ?.difference,
    "0.01",
  );
  old.label = "Previous heading";
  const revised = continuityRows(current, prior);
  assert.equal(
    revised.filter(
      (r) => r.status === "Prior only" || r.status === "Current only",
    ).length,
    2,
  );
  assert.ok(
    revised
      .filter((r) => r.status !== "Agreed")
      .every((r) => r.difference === null),
  );
  prior.notes[0].caption = "Old classification";
  assert.equal(
    continuityRows(current, prior).filter((r) => r.status === "Mapping changed")
      .length,
    1,
  );
  prior.facts.push(old);
  assert.throws(() => continuityRows(current, prior), /ambiguous/i);
});

test("a balanced comparative restatement still shows the signed account differences", async () => {
  const prior = await period(2025),
    current = await period(2026, true);
  const file = await priorFile(prior);
  const result = await priorComparison(current.log, file);
  const rows = result.rows.filter((v) => v.kind === "Account");
  assert.deepEqual(
    Object.fromEntries(rows.map((v) => [v.label, v.difference])),
    { A: "0.01", B: "-0.01" },
  );
  assert.ok(result.exceptions > 2);
  if (process.env.OA_COMPARATIVE_OUTPUT) {
    const dir = process.env.OA_COMPARATIVE_OUTPUT;
    mkdirSync(dir, { recursive: true });
    for (const [name, record] of [
      ["Previous", prior],
      ["Current", current],
    ] as const)
      writeFileSync(
        join(dir, name + ".audit"),
        await snapshot(record.log, true),
      );
  }
});
