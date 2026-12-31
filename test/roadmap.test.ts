import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import Excel from "exceljs";
import { randomBytes } from "node:crypto";
import { clientService } from "../server/portal.mjs";
import { configuration } from "../server/configuration.mjs";
import { makeAuthorizer } from "../server/access.mjs";
import {
  profiles,
  parseAccounts,
  binderKey,
  opening,
  folder,
} from "../src/accounts.ts";
import { fixture } from "./quality-fixture.ts";
import { current, event, uuid, type Event } from "../src/core.ts";
import { paper } from "../src/pilot.ts";
import { financialSources, carry } from "../src/financial.ts";
import { readiness } from "../src/audit.ts";
import { verifyLines, sourcesKey } from "../src/verification.ts";
import { tailor, library, renderDesign, type Area } from "../src/methods.ts";
import { refreshOffice, validateLinks } from "../src/exchange.ts";
import { snapshot, restore } from "../src/archive.ts";
import { compare } from "../src/balance.ts";
import { adjusted } from "../src/misstatements.ts";

test("each accounting export retains rejects, signed prior and exact matching", () => {
  for (const k of Object.keys(profiles) as (keyof typeof profiles)[]) {
    const { trial, receipt } = parseAccounts(k, [
      profiles[k],
      ["001", "0", "0.03", "", "0.01"],
      ["002", "0", "", "0.03", "-0.01"],
      ["001", "0", "0", "0", "0"],
      ["003", "0", "1", "1", "0"],
      ["004", "0", "1.123", "0", "0"],
    ]);
    assert.deepEqual(
      receipt.rejected.map((v) => v.line),
      [4, 5, 6],
    );
    assert.deepEqual(
      receipt.prior.map((v) => v.prior),
      ["1", "-1"],
    );
    assert.equal(
      compare({
        trial,
        movements: [
          { account: "001", debit: "3", credit: "0" },
          { account: "002", debit: "0", credit: "3" },
        ],
      }).exceptions,
      0,
    );
    assert.throws(() => parseAccounts(k, [[...profiles[k], "Debit"]]));
  }
});
test("digital statement casts, prior, notes, stable issue identity and changed observations", () => {
  const pages = [
    "Item | Inventory | 90 | 80 | 5\nTotal | Assets | 91 | 80 | Inventory",
    "Note | 5 | 92 | 80",
  ];
  const figures = [{ caption: "Inventory", current: "9000", prior: "7600" }];
  const { findings } = verifyLines(pages, figures);
  assert.deepEqual(
    findings.map((v) => v.issue),
    ["Lead · prior", "Note 5 · current", "Casting · current"],
  );
  assert.equal(findings[1].page, 2);
  const annotated = findings.map((f) => ({ ...f, resolution: "Reviewed" }));
  const next = verifyLines(
    ["", pages[0].replace("91", "90"), pages[1].replace("92", "93")],
    figures,
    annotated,
  );
  assert.equal(next.cleared.length, 1);
  assert.equal(next.findings[0].page, 2);
  assert.equal(next.findings[0].resolution, "Reviewed");
  assert.equal(next.findings[1].resolution, "");
  const reduced = verifyLines(["Item | Inventory | 90 | 80"], [], annotated);
  assert.equal(reduced.cleared.length, 0);
  assert.equal(reduced.skipped.length, 3);
  assert.throws(() => verifyLines([pages[0] + "\n" + pages[0]], figures));
  assert.throws(() =>
    verifyLines(
      [
        pages[0]
          .replace("| Inventory\n", "| Unknown\n")
          .replace(/Inventory$/, "Unknown"),
      ],
      figures,
    ),
  );
});
test("templates are approved by normal risk review and exclusions remain explicit", () => {
  for (const area of Object.keys(library) as Area[]) {
    const { payload } = tailor(area, [0], "Policy", "Test", false, false);
    assert.equal(payload.ready, false);
    assert.ok(payload.rationale.includes("Excluded"));
  }
  assert.equal(
    tailor(
      "Inventory",
      [0, 1, 2, 3, 4, 5],
      "Significant stock",
      "Alex",
      true,
      false,
    ).payload.steps.length,
    6,
  );
  assert.throws(() => tailor("Inventory", [1], "", "Alex", true, false));
});
test("reclassifications only post once, links and derived workpapers go stale, managed rollover has no prior approvals", async () => {
  const { eng, log, lead, root, review, paper: prior } = await fixture();
  const balance = log.find((e) => e.payload.kind === "balance")!;
  const make = (
    payload: Event["payload"],
    target = uuid(),
    parents: string[] = [],
  ) => event(eng, payload, target, parents, "Alex");
  const journal = {
    id: uuid(),
    description: "Stock reclassification",
    paper: null,
    basis: "Invoice",
    response: "Agreed",
    amount: "20",
    category: "Factual",
    treatment: "Corrected",
    balance: balance.id,
    posting: "Journal",
    lines: [
      { account: "A", cents: "-20" },
      { account: "B", cents: "20" },
    ],
  } as const;
  const register = make(
    {
      kind: "register",
      threshold: log[1].id,
      items: [
        { ...journal, lines: [...journal.lines] },
        { ...journal, id: uuid(), posting: "Already reflected", lines: [] },
      ],
      communication: "Reported",
      qualitative: "Assessed",
      conclusion: "Completed",
      ready: true,
    },
    root.id,
  );
  log.push(register);
  assert.equal(financialSources(log).length, 0);
  log.push(review(register));
  const [s] = financialSources(log);
  assert.equal(s.rows[0].closing, "80");
  assert.equal(s.rows[0].entries.length, 1);
  assert.equal(s.net, 0n);
  const text = renderDesign(
    {
      title: "Movement",
      version: 1,
      caption: "Cash",
      body: "{current} / {prior} / {movement}",
      local: "Retained",
      condition: "Movement",
    },
    s,
  );
  assert.match(text, /0.80 \/ 1.00 \/ -0.20\nRetained/);
  prior.extensions = { [binderKey]: "Permanent" };
  const fresh = carry(log, "2027", "Alex", [prior.id], s.id);
  assert.equal(folder(fresh[1]), "Permanent");
  assert.equal(opening(fresh)[0].prior, "80");
  assert.equal(current(fresh).approved.size, 0);
  assert.ok(
    fresh[1].payload.kind === "paper" &&
      !fresh[1].payload.result &&
      !fresh[1].payload.response,
  );
  const v = make(paper("Check", text));
  v.extensions = { [sourcesKey]: s.basis };
  log.push(v);
  const book = new Excel.Workbook();
  await book.xlsx.load(await refreshOffice(log));
  validateLinks(book, log);
  assert.equal(
    book.getWorksheet("Linked balances")!.getCell("H2").value,
    "0.80",
  );
  const copy = await restore(
    new File([await snapshot(log, true)], "trial.audit"),
  );
  assert.equal(financialSources(copy)[0].rows[0].closing, "80");
  const revision = make(balance.payload, balance.target, [balance.id]);
  log.push(revision);
  assert.equal(financialSources(log).length, 0);
  assert.ok(readiness(log).invalid.has(v.target));
  assert.throws(() => validateLinks(book, log), /stale/);
  assert.throws(() => carry(log, "2027", "Alex", [], lead.id));
});
test("device credentials are independently revocable and ambiguous tokens fail closed", async () => {
  const a = randomBytes(32).toString("hex"),
    b = randomBytes(32).toString("hex");
  function config(second: string) {
    return configuration({
      AUDIT_USERS: JSON.stringify([
        {
          name: "Alex",
          role: "preparer",
          engagements: [uuid()],
          devices: [
            { label: "Desk", token: a, revoked: false },
            { label: "Laptop", token: second, revoked: true },
          ],
        },
      ]),
    });
  }
  const auth = makeAuthorizer(config(b));
  assert.equal((await auth("Bearer " + a)).device, "Desk");
  assert.equal(await auth("Bearer " + b), undefined);
  assert.throws(() => config(a));
});
test("multi-file intake is isolated, rejects duplicates, logs reminders and requires the latest resubmission", async () => {
  const db = new DatabaseSync(":memory:"),
    eng = uuid(),
    service = clientService(db, {
      encrypt: (v: string) => v,
      decrypt: (v: string) => v,
    });
  const call = (role: string, action: string, body = {}, name = role) =>
    service(
      { role, name, engagements: [eng] },
      { eng, action, ...body },
      (code: number, data: unknown) => ({ code, data }),
    );
  const { id } = (
    await call("manager", "request", {
      recipient: "client",
      title: "Invoices",
      due: "2027-01-01",
    })
  ).data;
  assert.equal((await call("manager", "remind", { id })).code, 200);
  assert.equal((await call("manager", "remind", { id })).code, 409);
  const files = ["A", "B"].map((name) => ({
    name,
    data: Buffer.from("%PDF-" + name).toString("base64"),
  }));
  assert.equal(
    (await call("client", "submit", { files, id }, "Other")).code,
    403,
  );
  assert.equal(
    (await call("client", "submit", { files: [files[0], files[0]], id })).code,
    400,
  );
  assert.equal((await call("client", "submit", { files, id })).code, 200);
  assert.equal((await call("client", "download", { id })).code, 403);
  const first = (await call("preparer", "download", { id })).data;
  assert.deepEqual(first.files, files);
  assert.equal(
    (
      await call("reviewer", "reject", {
        id,
        submission: first.submission,
        reason: "Wrong",
      })
    ).code,
    403,
  );
  assert.equal(
    (
      await call("preparer", "reject", {
        id,
        submission: first.submission,
        reason: "Wrong",
      })
    ).code,
    200,
  );
  assert.equal((await call("client", "submit", { files, id })).code, 200);
  assert.equal(
    (await call("preparer", "accept", { id, submission: first.submission }))
      .code,
    409,
  );
  const [{ submission, rejections }] = (await call("client", "list")).data;
  assert.equal(rejections[0].reason, "Wrong");
  assert.equal(
    (await call("preparer", "accept", { id, submission })).code,
    200,
  );
  db.close();
});
import { draftAccounts, translate } from "../src/accounts-pack.ts";
import { capacity } from "../src/capacity.ts";
import { appendEntry, readJournal } from "../src/firm.ts";
import { cycleTest } from "../src/cycles.ts";
import { readFileSync } from "node:fs";

test("two reporting periods, policy prompts, approved figures and exact currency conversion", async () => {
  const { log, report, review } = await fixture();
  const settings = {
    template: "Charity" as const,
    preparer: "Preparer",
    policies: ["Basis", "Grants", "Related parties"],
  };
  assert.throws(() => draftAccounts(log, settings));
  const a = draftAccounts([...log, report, review(report)], settings);
  assert.equal(new Set(a.facts.map((f) => f.statement)).size, 4);
  assert.deepEqual(
    a.notes.map((n) => n.current),
    ["1.00", "1.00"],
  );
  const rows = [
    ["account", "opening", "closing"],
    ["A", "0.01", "1.00"],
    ["B", "-0.01", "-1.00"],
  ];
  const fx = translate(rows, "NZD", "0.50", "0.98765");
  assert.deepEqual(
    fx.rows.map((r) => r.opening),
    ["0.01", "-0.01"],
  );
  assert.equal(fx.rows[1].closing, "-0.99");
  assert.throws(() => translate(rows.slice(0, 2), "NZD", "0.5", "1"));
  assert.throws(() => translate(rows, "NZD", "0", "1"));
});
test("job hours aggregate by current assignments, round once per rate and flag overlapping dates", () => {
  const log = readJournal(
    JSON.parse(readFileSync("examples/firm.json", "utf8")).entries,
  );
  const system = log[0];
  assert.ok(system.data.kind === "System");
  const d = {
    reference: "Inventory",
    person: system.data.personnel.split("\n")[0],
    start: "2027-01-01",
    end: "2027-01-02",
    rate: "101.01",
    actual: "0.50",
    budget: "3",
    decision: "Proceed",
    competence: "Supervised",
    conflictCheck: "Checked",
    kind: "Assignment",
  };
  for (let i = 0; i < 2; i++) {
    const id = uuid();
    log.push(
      appendEntry(log, {
        id,
        target: id,
        at: new Date().toISOString(),
        by: "A",
        date: "2026-12-31",
        parents: [],
        system: system.id,
        change: "",
        data: d,
      }),
    );
  }
  const { rows, jobs } = capacity(log);
  assert.deepEqual(jobs.get("Inventory"), {
    budget: 600n,
    hours: 100n,
    fees: 10102n,
  });
  assert.ok(rows.length === 2 && rows.every((r) => r.overlap));
});
test("business cycles group split payments and credits, detect gaps, out of order dispatch and net pay errors", () => {
  const header = ["reference", "party", "stage", "date", "amount", "sequence"];
  const options = {
    cycle: "Purchases" as const,
    asOf: "2026-06-30",
    days: 14,
    threshold: "100",
    next: "",
  };
  const line = (
    stage: string,
    n: string,
    sequence = "1",
    date = "2026-06-01",
  ) => ["A", "Supplier", stage, date, n, sequence];
  const raw = [
    header,
    line("Order", "100"),
    line("Receipt", "100"),
    line("Invoice", "100"),
    line("Credit", "20"),
    line("Payment", "40"),
    line("Payment", "40", "4"),
  ];
  const r = cycleTest(raw, options);
  assert.deepEqual(r.sequence, ["Payment missing 2–3"]);
  assert.equal(r.rows[0].open, "0.00");
  assert.equal(r.flagged, 0);
  assert.ok(
    cycleTest(raw.slice(0, 6), options).rows[0].flags.includes("Overdue"),
  );
  assert.ok(
    cycleTest(
      [
        header,
        line("Dispatch", "100", "1", "2026-06-02"),
        line("Invoice", "100"),
      ],
      { ...options, cycle: "Sales" },
    ).rows[0].flags.includes("Out of order"),
  );
  const payroll = cycleTest(
    [
      header,
      line("Approved", "400"),
      line("Gross", "400"),
      line("Deduction", "120"),
      line("Net", "290"),
      line("Payment", "280"),
    ],
    { ...options, cycle: "Payroll" },
  );
  assert.deepEqual(payroll.rows[0].flags, ["Net pay variance"]);
  assert.throws(() => cycleTest(raw, { ...options, asOf: "2026-05-01" }));
});

import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { checksKey } from "../src/verification.ts";
test("statement references bind to the original PDF, page and financial revision", async () => {
  const { eng, log } = await fixture();
  const [s] = financialSources(log);
  const doc = event(
    eng,
    {
      kind: "doc",
      value: {
        supplier: "",
        invoice: "",
        cents: 0,
        currency: "AUD",
        date: "",
        name: "Sample.pdf",
        engine: "Test",
        abn: "",
        gst: "",
        hash: "a".repeat(64),
        data: "",
        annualPages: 2,
      },
    },
    uuid(),
    [],
    "Alex",
  );
  log.push(doc);
  assert.ok(doc.payload.kind === "doc");
  doc.payload.value.annualPages = 2;
  const v = event(eng, paper("Review", "Check"), uuid(), [], "Alex");
  const check = {
    ...verifyLines(["Item | Cash | 1 | 1 | 1", "Note | 1 | 2 | 1"], []),
    tolerance: 0,
    doc: doc.target,
    hash: doc.payload.value.hash,
  };
  v.extensions = { [sourcesKey]: s.basis, [checksKey]: check };
  validateWorkbenchLinks([...log, v]);
  check.findings[0].page = 3;
  assert.throws(() => validateWorkbenchLinks([...log, v]), /page/);
  check.findings[0].page = 2;
  check.hash = "e".repeat(64);
  assert.throws(() => validateWorkbenchLinks([...log, v]), /hash/);
  v.extensions = { [sourcesKey]: s.basis.toReversed() };
  assert.throws(() => validateWorkbenchLinks([...log, v]), /financial/);
});

import { wordDraft } from "../src/word.ts";
import JSZip from "jszip";
test("Word balance fields bind only generated local variables and escape imported captions", async () => {
  const fields = [
    {
      source: "Synthetic & Co",
      caption: "Stock </w:t>",
      current: "90.00",
      prior: "-100.00",
    },
  ];
  const zip = await JSZip.loadAsync(await wordDraft(() => [], fields));
  const xml = await zip.file("word/document.xml")!.async("text");
  assert.match(xml, /Stock &lt;\/w:t&gt;/);
  assert.match(xml, /DOCVARIABLE OA_1_Current/);
  assert.match(xml, /DOCVARIABLE OA_1_Prior/);
  const settings = await zip.file("word/settings.xml")!.async("text");
  assert.match(settings, /w:name="OA_1_Current" w:val="90.00"/);
  assert.match(settings, /w:name="OA_1_Prior" w:val="-100.00"/);
  assert.throws(() =>
    wordDraft(() => [], [{ ...fields[0], current: "=SUM(1)" }]),
  );
});
