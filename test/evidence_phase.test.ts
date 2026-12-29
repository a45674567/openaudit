import assert from "node:assert/strict";
import test from "node:test";
import Excel from "exceljs";
import { event, uuid, current, type Event } from "../src/core.ts";
import {
  analysePages,
  emptyLayout,
  details,
  layouts,
  extractionKey,
} from "../src/extraction.ts";
import {
  allocationKey,
  usage,
  allocate,
  validateAllocation,
  bankDraft,
  statement,
  proposeBank,
  reconcile,
} from "../src/settlement.ts";
import { addExchange, changes, importExchange } from "../src/exchange.ts";
import { paper } from "../src/pilot.ts";
import { readiness } from "../src/audit.ts";
import { snapshot, restore } from "../src/archive.ts";
import { encode, hash } from "../src/bytes.ts";

async function example() {
  const eng = uuid();
  const ev = [
    event(
      eng,
      { kind: "eng", name: "Synthetic", period: "2026" },
      eng,
      [],
      "A",
    ),
  ];
  const fields = {
    currency: "AUD",
    supplier: "Company",
    date: "2026-05-04",
    invoice: "Item",
  };
  for (const cents of [5000, 4000, 1000])
    ev.push(
      event(
        eng,
        {
          kind: "row",
          value: {
            ...fields,
            cents,
            source: "test",
            line: ev.length,
            description: "",
          },
        },
        undefined,
        [],
        "A",
      ),
    );
  for (const cents of [10000, -1000]) {
    const data = new TextEncoder().encode("%PDF-1.7 synthetic " + cents);
    ev.push(
      event(
        eng,
        {
          kind: "doc",
          value: {
            ...fields,
            cents,
            abn: "",
            gst: "",
            name: "example",
            engine: "fixture",
            data: encode(data),
            hash: await hash(data),
          },
        },
        undefined,
        [],
        "A",
      ),
    );
  }
  const { rows, docs } = current(ev);
  const lines = [
    { row: rows[0].id, doc: docs[0].id, value: "60" },
    { row: rows[0].id, doc: docs[1].id, value: "-10" },
    { row: rows[1].id, doc: docs[0].id, value: "40" },
  ];
  return { ev, eng, rows, docs, lines };
}
test("literal labels, multiple pages, line amounts and sign handling", async () => {
  const layout = {
    ...emptyLayout,
    name: "Trade",
    Total: "Net [AUD]",
    Supplier: "Company",
    Invoice: "Ref.",
  };
  const { fields, info } = analysePages(
    [
      {
        text: "Credit memo\nCompany: Sample\nRef. INV9\nDate: 20/06/2026\nItems Qty Price Amount\nOne 2 30.00 60.00",
      },
      { text: "Net [AUD]: $60.00" },
    ],
    2,
    [],
    layout,
  );
  assert.deepEqual(
    [
      fields.cents,
      fields.date,
      fields.supplier,
      fields.invoice,
      info.totalPage,
    ],
    [-6000, "2026-06-20", "Sample", "INV9", 2],
  );
  assert.deepEqual(info.lines, [
    {
      page: 1,
      line: 6,
      description: "One",
      quantity: "2",
      unit: "30.00",
      cents: 6000,
    },
  ]);
  assert.equal(
    analysePages([{ text: "Credit note\nTotal AUD -10.00" }], 1).fields.cents,
    -1000,
  );
  const a = analysePages(
    [
      { text: "Total AUD 10.00" },
      { text: "Grand total AUD 120.00\nAmount due: $20.00" },
    ],
    2,
  );
  assert.equal(a.fields.cents, 12000);
  assert.match(a.info.warnings.join(","), /Different totals/);
  assert.equal(
    analysePages([{ text: "Bank statement\nNZD\nTotal AUD $30.00" }], 1).fields
      .currency,
    "",
  );
  assert.equal(
    analysePages([{ text: "Total 1.00" }], 1, [], layout).fields.currency,
    "",
  );
  const { ev } = await example();
  ev[4].extensions = { [extractionKey]: info };
  const restored = await restore(
    new File([await snapshot(ev, true)], "test.audit"),
  );
  assert.deepEqual(layouts(restored), [layout]);
  assert.deepEqual(details(restored[4]), info);
});
test("allocations are exact, versioned and survive export and review", async () => {
  const { ev, rows, lines, docs } = await example();
  const next = allocate(ev, lines, "Credit applied", "Preparer");
  assert.equal(next.length, 2);
  const log = [...ev, ...next];
  assert.equal(usage(log).used.get(docs[0].hash), 10000n);
  const edited = allocate(log, lines, "Recheck", "Auditor");
  assert.equal(edited[0].parents[0], next[0].id);
  assert.equal(usage([...log, ...edited]).problems.size, 0);
  for (const v2 of [false, true]) {
    const out = await restore(
      new File([await snapshot(log, v2)], "test.audit"),
    );
    assert.deepEqual(out.at(-1)?.extensions, next[1].extensions);
  }
  const broken = structuredClone(next[0]);
  broken.extensions = { [allocationKey]: [{ doc: docs[0].id, cents: 5000 }] };
  assert.throws(() => validateAllocation(broken, rows[0], usage(log).byId));
  await assert.rejects(async () =>
    restore(new File([await snapshot([...ev, broken])], "bad.audit")),
  );
  assert.throws(
    () => allocate(ev, [{ ...lines[0], value: "49.99" }], "Mismatch", "A"),
    /equal/,
  );
  assert.throws(
    () => allocate(ev, [{ ...lines[1], value: "50" }], "Bad credit", "A"),
    /sign/,
  );
  const extra = [{ row: rows[2].id, doc: docs[0].id, value: "10" }];
  assert.throws(() => allocate(log, extra, "Reuse", "B"), /allocated/);
  const offline = [...log, ...allocate(ev, extra, "Offline", "B")];
  assert.equal(usage(offline).problems.size, 3);
  assert.ok(
    readiness(offline).issues.some((v) => v.includes("invoice allocations")),
  );
});
test("bank proposals reject ambiguity, repeated assignment and imbalances", async () => {
  const { ev, rows } = await example();
  const header = ["Date", "Reference", "Amount"];
  const entry = ["2026-05-04", "Item", "-50.00"];
  const lines = statement([header, entry, ["2026-05-04", "Grouped", "-50.00"]]);
  assert.deepEqual(proposeBank(lines, rows, -1), [[rows[0].id], []]);
  assert.deepEqual(proposeBank([lines[0], lines[0]], rows, -1), [[], []]);
  assert.deepEqual(proposeBank(lines, [rows[0], rows[0]], -1), [[], []]);
  const split = [[rows[0].id], [rows[1].id, rows[2].id]];
  assert.equal(reconcile(lines, rows, split, -1, "100", "0").difference, 0n);
  assert.equal(reconcile(lines, rows, [[], []], 1, "0", "1").outstanding, 2);
  assert.throws(
    () => reconcile(lines, rows, [[rows[0].id], [rows[0].id]], -1, "100", "0"),
    /once/,
  );
  assert.throws(() => reconcile(lines, rows, split, 1, "100", "0"), /differ/);
  assert.throws(() => statement([header, ["2026-02-29", "wrong", "20"]]));
  assert.throws(() =>
    statement([
      [...header, "Currency"],
      [...entry, "USD"],
    ]),
  );
  assert.equal(
    bankDraft(ev, "bank.csv", "b".repeat(64), lines, split, -1, "100", "0", "A")
      .payload.kind,
    "paper",
  );
});
test("Excel updates require exact drafts, expected formulas and explicit text", async () => {
  const { ev, eng } = await example();
  const original = event(
    eng,
    paper("GST check", "Compare totals"),
    undefined,
    [],
    "A",
  );
  const base = [...ev, original];
  const book = new Excel.Workbook();
  addExchange(book, base);
  const ws = book.getWorksheet("Updates")!;
  const run = () => changes(book, base, "B", "a".repeat(64));
  assert.throws(run, /No changed/);
  ws.getCell("E2").value = "Investigate June";
  const [e] = run();
  assert.deepEqual(e.parents, [original.id]);
  assert.ok(
    e.payload.kind === "paper" &&
      !e.payload.ready &&
      e.payload.result === "Investigate June",
  );
  assert.throws(() => changes(book, [...base, e], "B", ""), /stale/);
  const data = await book.xlsx.writeBuffer();
  assert.equal(
    (await importExchange(new File([data], "audit.xlsx"), base, "B")).length,
    1,
  );
  ws.getCell("F2").value = { formula: "1+2", result: 3 };
  assert.throws(run, /plain text/);
  ws.getCell("F2").value = "Example";
  ws.getCell("G2").value = { formula: "1+2", result: 3 };
  assert.throws(run, /formula/);
  ws.getCell("A2").value = uuid();
  assert.throws(run, /engagement/);
});

import { spawn } from "node:child_process";
import { readyPort } from "./server-start.ts";
test("firm sync rejects invalid splits, retains concurrent overuse and checks bank references", async () => {
  const { ev, eng, lines, rows, docs } = await example();
  const token = uuid();
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      AUDIT_POSTGRES: "",
      AUDIT_DB: ":memory:",
      PORT: "0",
      HOST: "127.0.0.1",
      AUDIT_USERS: JSON.stringify([
        { role: "manager", name: "A", token, engagements: [eng] },
      ]),
    },
  });
  try {
    const port = await readyPort(child);
    const send = (events: Event[]) =>
      fetch("http://127.0.0.1:" + port + "/api/sync", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        body: JSON.stringify({ eng, cursor: 0, events }),
      });
    const split = allocate(ev, lines, "split", "A");
    assert.equal((await send(ev)).status, 200);
    const bad = structuredClone(split[0]);
    bad.extensions = { [allocationKey]: [{ doc: docs[0].id, cents: 5000 }] };
    assert.equal((await send([bad])).status, 400);
    assert.equal((await send(split)).status, 200);
    const bank = bankDraft(
      [...ev, ...split],
      "test.csv",
      "a".repeat(64),
      [{ line: 2, reference: "Test", date: "2026-05-04", cents: -5000 }],
      [[rows[0].id]],
      -1,
      "100",
      "50",
      "A",
    );
    assert.equal((await send([bank])).status, 200);
    const race = allocate(
      ev,
      [{ row: rows[2].id, doc: docs[0].id, value: "10" }],
      "other device",
      "A",
    );
    const reply = await send(race);
    assert.equal(reply.status, 200);
    const { events } = await reply.json();
    assert.equal(usage(events).problems.size, 3);
  } finally {
    child.kill();
  }
});
