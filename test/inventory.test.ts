import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn } from "node:child_process";
import { readyPort } from "./server-start.ts";
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tableFromArrays, tableToIPC } from "apache-arrow";
import { PDFDocument } from "pdf-lib";
import Excel from "exceljs";
import { current, event, uuid, type Event } from "../src/core.ts";
import { draw } from "../src/sampling.ts";
import { readiness, type Payload } from "../src/audit.ts";
import { snapshot, restore } from "../src/archive.ts";
import { encode, hash } from "../src/bytes.ts";
import { reportData } from "./report-fixture.ts";
import { reportTarget } from "../src/reporting.ts";
import { financialSources } from "../src/financial.ts";
import { tailor } from "../src/methods.ts";
import { draftAccounts } from "../src/accounts-pack.ts";
import { refreshOffice, validateLinks } from "../src/exchange.ts";
import { sourcesKey } from "../src/verification.ts";
import { designDraft } from "../src/designer.ts";
import { paper } from "../src/pilot.ts";
const parquet = createRequire(import.meta.url)("parquet-wasm");

test("inventory sample through to note, workbook and a changed underlying source", async () => {
  const eng = uuid(),
    log: Event[] = [];
  const record = (
    p: Payload,
    target = uuid(),
    parents: string[] = [],
    by = "Preparer",
  ) => {
    const v = event(eng, p, target, parents, by);
    log.push(v);
    return v;
  };
  function review(v: Event) {
    record(
      {
        kind: "review",
        revision: v.id,
        text:
          "Synthetic exercise · checked " +
          v.payload.kind +
          " against referenced support.",
      },
      v.target,
      [],
      "Reviewer",
    );
  }
  const root = record(
    { kind: "eng", name: "Synthetic Inventory Workshop", period: "June 2026" },
    eng,
  );
  const threshold = record({
    kind: "threshold",
    basis: "Inventory",
    benchmark: 10000,
    rate: 500,
    performance: 7000,
    rationale: "Teaching case",
  });
  review(threshold);
  const { payload } = tailor(
    "Inventory",
    [0, 1, 2, 3, 4, 5],
    "Material stock exposed to obsolescence.",
    "Preparer",
    true,
    false,
  );
  const risk = record({
    ...payload,
    ready: true,
    controls: "Compare costs to subsequent sales and inspect damaged stock.",
  });
  review(risk);
  const fields = {
    supplier: "Synthetic Workshop",
    invoice: "SKU-01",
    cents: 10000,
    currency: "AUD",
    date: "2026-06-30",
  };
  const row = record({
    kind: "row",
    value: {
      ...fields,
      line: 2,
      source: "stock.csv",
      description: "Spare parts",
    },
  });
  const sample = await draw(current(log).rows, "Random", 1, uuid());
  record({
    kind: "sample",
    ...sample,
    rationale: "Single-line teaching population.",
  });
  assert.deepEqual(sample.selected, [row.target]);
  const pdf = await PDFDocument.create();
  const page = pdf.addPage();
  page.drawText("Synthetic SKU-01 | cost AUD 100 | July net proceeds AUD 90", {
    x: 30,
    y: 670,
    size: 13,
  });
  const raw = await pdf.save();
  const doc = record({
    kind: "doc",
    value: {
      ...fields,
      hash: await hash(raw),
      data: encode(raw),
      engine: "Synthetic",
      name: "stock.pdf",
      abn: "",
      gst: "",
    },
  });
  const decision = record(
    {
      kind: "decision",
      value: {
        status: "Exception",
        links: [
          {
            doc: doc.target,
            region: { x: 0.04, y: 0.17, w: 0.8, h: 0.05, page: 1 },
          },
        ],
        reason: "Net proceeds AUD 10 below carrying value.",
      },
    },
    row.target,
  );
  review(decision);
  const work = payload.steps.map((s, i) => {
    const v = record({
      ...paper("Inventory " + (i + 1), s.procedure, "ASA 330"),
      risk: payload.description,
      assertion: s.assertion,
      assessment: "Significant",
      owner: "Preparer",
      response: { risk: risk.target, revision: risk.id, step: s.id },
      ready: true,
      adjustment: i === 3 ? 1000 : 0,
      corrected: i === 3,
      evidence: i === 3 ? [{ row: row.target, revision: decision.id }] : [],
      result: i === 3 ? "Cost 100, NRV 90." : "Synthetic exercise only",
      conclusion: i === 3 ? "Write down by 10" : "Simulated response only",
    });
    review(v);
    return v;
  });
  const csv =
    "journal,account,posting_date,debit,credit,entered_by,entry_type\nJ1,1200,2026-06-30,100,0,Test,manual\nJ1,3000,2026-06-30,0,100,Test,manual\n";
  const table = tableFromArrays({
    record: new BigInt64Array([1n, 2n]),
    journal: ["J1", "J1"],
    account: ["1200", "3000"],
    posting_date: ["2026-06-30", "2026-06-30"],
    debit: ["100", "0"],
    credit: ["0", "100"],
    entered_by: ["Test", "Test"],
    entry_type: ["manual", "manual"],
  });
  const data = parquet.writeParquet(
    parquet.Table.fromIPCStream(tableToIPC(table, "stream")),
  );
  const ledgerHash = await hash(data);
  const ledger = record({
    kind: "ledger",
    source: "stock-ledger.csv",
    sourceHash: await hash(new TextEncoder().encode(csv)),
    hash: ledgerHash,
    data: encode(data),
    accepted: 2,
    rejected: 0,
    imbalances: 0,
    flagged: 2,
    debit: "100.00",
    credit: "100.00",
    engine: "Synthetic",
  });
  const trial = [
    ["1000", "0", "Cash"],
    ["1200", "10000", "Inventory"],
    ["3000", "-10000", "Equity"],
    ["6000", "0", "Write down"],
  ];
  const trialCsv =
    "account,opening,closing\n1000,0,0\n1200,0,100\n3000,0,-100\n6000,0,0\n";
  const balance = record(
    {
      kind: "balance",
      ledgerHash,
      source: "trial.csv",
      sourceHash: await hash(new TextEncoder().encode(trialCsv)),
      trial: trial.map(([account, closing]) => ({
        account,
        opening: "0",
        closing,
      })),
      movements: [
        { account: "1200", debit: "10000", credit: "0" },
        { account: "3000", debit: "0", credit: "10000" },
      ],
      conclusion: "Agrees to source",
      investigation: "",
    },
    ledger.id,
  );
  review(balance);
  const lead = record(
    {
      kind: "lead",
      balance: balance.id,
      ledger: ledger.id,
      threshold: "2000",
      source: "Synthetic prior",
      lines: trial.map(([account, prior, caption]) => ({
        account,
        prior,
        caption,
      })),
      notes: [
        {
          caption: "Inventory",
          explanation: "Stock valuation",
          papers: [work[3].id],
        },
      ],
      ready: true,
      retirement: "",
      conclusion: "Agrees before correction",
    },
    ledger.target,
  );
  review(lead);
  const entry = uuid();
  const register = record(
    {
      kind: "register",
      threshold: threshold.id,
      communication: "Raised with management",
      qualitative: "Obsolete stock",
      ready: true,
      conclusion: "Record correction",
      items: [
        {
          id: entry,
          paper: work[3].id,
          description: "NRV",
          basis: "July sale",
          response: "Agreed",
          category: "Judgemental",
          treatment: "Corrected",
          amount: "1000",
          posting: "Journal",
          balance: balance.id,
          lines: [
            { account: "1200", cents: "-1000" },
            { account: "6000", cents: "1000" },
          ],
        },
      ],
    },
    root.id,
  );
  review(register);
  const p = reportData(lead.id, balance.id);
  p.register = register.id;
  p.prior.openingCash = "0";
  p.prior.openingEquity = "10000";
  p.mapping.push(
    { caption: "Inventory", section: "Other current assets" },
    { caption: "Write down", section: "Expenses" },
  );
  const report = record(p, reportTarget(eng));
  review(report);
  const [s] = financialSources(log);
  assert.equal(s.rows[1].closing, "9000");
  assert.deepEqual(s.rows[1].entries, [entry]);
  const draft = draftAccounts(log, {
    template: "Company · AASB 1060",
    policies: ["Training case", "Lower of cost and NRV", "Illustrative"],
    preparer: "Case author",
  });
  assert.equal(
    draft.notes.find((v) => v.caption === "Inventory")?.current,
    "90.00",
  );
  const linked = record(
    paper("Inventory note check", "Compare adjusted inventory with Note 3."),
  );
  linked.extensions = { [sourcesKey]: s.basis };
  const pack = await refreshOffice(log),
    book = new Excel.Workbook();
  await book.xlsx.load(pack);
  validateLinks(book, log);
  assert.equal(
    book.getWorksheet("Linked balances")!.getCell("H3").value,
    "90.00",
  );
  const file = await snapshot(log, true);
  const replay = await restore(new File([file], "inventory.audit"));
  assert.equal(readiness(replay).reporting.status, "Reviewed");
  if (process.env.OA_INVENTORY_OUTPUT) {
    const out = process.env.OA_INVENTORY_OUTPUT;
    mkdirSync(out, { recursive: true });
    for (const [name, bytes] of Object.entries({
      "stock-ledger.csv": csv,
      "trial.csv": trialCsv,
      "Linked balances.xlsx": pack,
      "Inventory.audit": file,
      "stock.pdf": raw,
      "accounts.json": JSON.stringify(draft, null, 2),
    }))
      writeFileSync(join(out, name), bytes);
  }
  const changed = record(balance.payload, balance.target, [balance.id]);
  const devices = ["Desk", "Offline"].map((label) => ({
    label,
    token: uuid(),
    revoked: false,
  }));
  const reviewer = uuid();
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      AUDIT_DB: ":memory:",
      AUDIT_POSTGRES: "",
      PORT: "0",
      HOST: "127.0.0.1",
      AUDIT_USERS: JSON.stringify([
        { name: "Preparer", role: "preparer", engagements: [eng], devices },
        {
          name: "Reviewer",
          role: "reviewer",
          engagements: [eng],
          token: reviewer,
        },
      ]),
    },
  });
  try {
    const port = await readyPort(child);
    const sync = (events: Event[], token = devices[0].token, cursor = 0) =>
      fetch("http://127.0.0.1:" + port + "/api/sync", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        body: JSON.stringify({ eng, cursor, events }),
      });
    for (const e of replay) {
      const result = await sync(
        [e],
        e.by === "Reviewer" ? reviewer : devices[0].token,
      );
      assert.equal(
        result.status,
        200,
        e.payload.kind +
          " · " +
          (await result.text().then((t) => t.slice(0, 65))),
      );
    }
    const bad = {
      ...linked,
      id: uuid(),
      extensions: { [sourcesKey]: s.basis.toReversed() },
    };
    assert.equal((await sync([bad])).status, 400);
    const second = await (await sync([], devices[1].token)).json();
    assert.equal(second.grant.device, "Offline");
    assert.deepEqual(
      second.events.map((e: Event) => e.id),
      replay.map((e) => e.id),
    );
    assert.equal(readiness(second.events).reporting.status, "Reviewed");
    validateLinks(book, second.events);
    // Recompute controlled template values on the firm server. A rejected
    // submission must not occupy its ID or advance the second device cursor.
    const draft = designDraft(
      replay,
      {
        title: "Trace inventory",
        version: 1,
        caption: "Inventory",
        body: "Recheck {current}",
        condition: "Always",
        local: "Retain dispatch notes.",
      },
      s.basis.join("/"),
    );
    const design = event(eng, draft.payload, uuid(), [], "Preparer");
    design.extensions = draft.extensions;
    assert.equal(
      (
        await sync([
          {
            ...design,
            payload: { ...draft.payload, procedure: "Recheck 999.00" },
          },
        ])
      ).status,
      400,
    );
    assert.equal((await sync([design])).status, 200);
    const received = await (
      await sync([], devices[1].token, second.cursor)
    ).json();
    assert.deepEqual(received.events, [design]);
    assert.equal((await sync([changed])).status, 200);
    const delta = await (
      await sync([], devices[1].token, received.cursor)
    ).json();
    assert.deepEqual(
      delta.events.map((e: Event) => e.id),
      [changed.id],
    );
    assert.equal(
      readiness([...second.events, ...delta.events]).reporting.status,
      "Reassess",
    );
  } finally {
    child.kill();
  }

  assert.equal(readiness(log).reporting.status, "Reassess");
  assert.ok(readiness(log).invalid.has(linked.target));
  assert.throws(() => validateLinks(book, log));
});
