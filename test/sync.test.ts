import { newAnnualDocument, newInformation } from "../src/other-information.ts";
import { qualityFixture } from "./quality-fixture.ts";
import { estimateData } from "./estimate-fixture.ts";
import { reportData } from "./report-fixture.ts";
import { reportTarget } from "../src/reporting.ts";
import { assessment } from "./closing-fixture.ts";
import { closingTarget } from "../src/closing.ts";
import { caseFixture } from "./confirmation-fixture.ts";
import { riskFixture } from "./risk-fixture.ts";
import { draw } from "../src/sampling.ts";
import { hash, encode } from "../src/bytes.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { event, uuid, type Event } from "../src/core.ts";
test(
  "sync isolates engagements, enforces roles and replays idempotently",
  { timeout: 12000 },
  async () => {
    const eng = uuid(),
      other = uuid(),
      port = String(20000 + Math.floor(Math.random() * 20000));
    const users = ["reviewer", "preparer"].map((role) => ({
      role,
      name: role,
      token: uuid(),
      engagements: [eng],
    }));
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
      const send = (i: number, events: Event[] = [], cursor = 0, room = eng) =>
        fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + users[i].token },
          body: JSON.stringify({ eng: room, events, cursor }),
        });
      const ev = event(
        eng,
        { kind: "eng", name: "Demo", period: "2026" },
        eng,
        [],
        "Alice",
      );
      assert.equal((await send(0, [ev])).status, 403);
      assert.equal((await send(1, [], 0, other)).status, 403);
      assert.equal((await send(1, [ev])).status, 200);
      const replay = await (await send(1, [ev])).json();
      assert.deepEqual(replay.events, [ev]);
      assert.deepEqual(
        (await (await send(0, [], replay.cursor)).json()).events,
        [],
      );
      const d = event(
        eng,
        {
          kind: "decision",
          value: { status: "Exception", reason: "Missing", links: [] },
        },
        uuid(),
        [],
        "Alice",
      );
      const r = event(
        eng,
        { kind: "review", text: "Seen", revision: d.id },
        d.target,
        [],
        "Bob",
      );
      assert.equal((await send(1, [d])).status, 200);
      assert.equal((await send(1, [r])).status, 403);
      assert.equal((await send(0, [r])).status, 200);
      assert.equal(
        (await (await send(1, [], replay.cursor)).json()).events.length,
        2,
      );
      const raw = new TextEncoder().encode("ledger");
      const ledger = event(
        eng,
        {
          kind: "ledger",
          source: "ledger.csv",
          sourceHash: "1".repeat(64),
          hash: await hash(raw),
          data: encode(raw),
          accepted: 2,
          rejected: 0,
          imbalances: 0,
          flagged: 0,
          debit: "1.00",
          credit: "1.00",
          engine: "test",
        },
        uuid(),
        [],
        "Alice",
      );
      const comparison = event(
        eng,
        {
          kind: "balance",
          source: "tb.csv",
          sourceHash: "2".repeat(64),
          ledgerHash: await hash(raw),
          trial: [
            { account: "A", opening: "0", closing: "100" },
            { account: "B", opening: "0", closing: "-100" },
          ],
          movements: [
            { account: "A", debit: "100", credit: "0" },
            { account: "B", debit: "0", credit: "100" },
          ],
          conclusion: "Agreed",
          investigation: "",
        },
        ledger.id,
        [],
        "Alice",
      );
      const approval = event(
        eng,
        { kind: "review", text: "Checked", revision: comparison.id },
        ledger.id,
        [],
        "Bob",
      );
      assert.equal((await send(1, [comparison])).status, 400);
      assert.equal((await send(1, [ledger])).status, 200);
      assert.equal((await send(0, [comparison])).status, 403);
      assert.equal((await send(1, [comparison])).status, 200);
      assert.equal((await send(1, [approval])).status, 403);
      assert.equal((await send(0, [approval])).status, 200);
      const value = {
        source: "example.csv",
        line: 2,
        description: "",
        cents: 100,
        invoice: "INV",
        currency: "AUD",
        date: "2026-06-01",
        supplier: "ABC",
      };
      const row = event(eng, { kind: "row", value }, d.target, [], "Alice");
      const sample = event(
        eng,
        {
          kind: "sample",
          ...(await draw([{ ...value, id: row.target }], "Random", 1, uuid())),
          rationale: "Test",
        },
        uuid(),
        [],
        "Alice",
      );
      const data = {
        kind: "evaluation" as const,
        tests: [
          { row: d.target, revision: d.id, audited: 90, finding: "Check" },
        ],
        assessment: "Test",
        conclusion: "Agreed",
        members: [row.id],
        tolerance: 100,
        ready: true,
        retired: false,
        scope: false,
      };
      const evaluated = event(eng, data, sample.id, [], "Alice");
      const reviewed = event(
        eng,
        { kind: "review", revision: evaluated.id, text: "Checked" },
        sample.id,
        [],
        "Bob",
      );
      assert.equal((await send(1, [evaluated])).status, 400);
      assert.equal((await send(1, [row, sample])).status, 200);
      assert.equal(
        (
          await send(1, [
            { ...evaluated, payload: { ...data, members: [d.id] } },
          ])
        ).status,
        400,
      );
      assert.equal((await send(1, [evaluated])).status, 200);
      assert.equal((await send(1, [reviewed])).status, 403);
      assert.equal((await send(0, [reviewed])).status, 200);
      const fixture = riskFixture(eng);
      const riskApproval = fixture.review(fixture.risk);
      const linkedApproval = fixture.review(fixture.paper);
      const invalid = {
        ...fixture.paper,
        payload: { ...fixture.data, procedure: "Unrelated" },
      };
      assert.equal((await send(1, [fixture.paper])).status, 400);
      assert.equal((await send(0, [fixture.risk])).status, 403);
      assert.equal((await send(1, [fixture.risk])).status, 200);
      assert.equal((await send(1, [riskApproval])).status, 403);
      assert.equal((await send(0, [riskApproval])).status, 200);
      assert.equal((await send(1, [invalid])).status, 400);
      assert.equal((await send(1, [fixture.paper])).status, 200);
      assert.equal((await send(0, [linkedApproval])).status, 200);
      const lead = {
        kind: "lead" as const,
        ledger: ledger.id,
        balance: comparison.id,
        source: "Prior",
        threshold: "100",
        ready: true,
        retirement: "",
        conclusion: "Checked",
        lines: [
          { account: "A", caption: "Cash", prior: "100" },
          { account: "B", caption: "Equity", prior: "-100" },
        ],
        notes: [
          { caption: "Cash", papers: [fixture.paper.id], explanation: "" },
        ],
      };
      const schedule = event(eng, lead, ledger.target, [], "Alice");
      for (const patch of [
        { balance: d.id },
        { ledger: other },
        { lines: lead.lines.slice(1) },
        { notes: [{ ...lead.notes[0], papers: [fixture.risk.id] }] },
      ])
        assert.equal(
          (await send(1, [{ ...schedule, payload: { ...lead, ...patch } }]))
            .status,
          400,
        );
      assert.equal((await send(0, [schedule])).status, 403);
      assert.equal((await send(1, [schedule])).status, 200);
      assert.equal(
        (await send(0, [fixture.review(schedule, "Alice")])).status,
        403,
      );
      assert.equal((await send(0, [fixture.review(schedule)])).status, 200);
      const threshold = fixture.log.find(
        (e) => e.payload.kind === "threshold",
      )!;
      const item = {
        id: uuid(),
        paper: fixture.paper.id,
        description: "Omitted fee",
        category: "Factual" as const,
        treatment: "Corrected" as const,
        amount: "50",
        basis: "Bank statement",
        response: "Agreed",
        posting: "Journal" as const,
        balance: comparison.id,
        lines: [
          { account: "A", cents: "50" },
          { account: "B", cents: "-50" },
        ],
      };
      const register = {
        kind: "register" as const,
        threshold: threshold.id,
        items: [item],
        ready: true,
        communication: "Discussed",
        qualitative: "Reviewed prior period",
        conclusion: "Tested",
      };
      const reg = event(eng, register, ev.id, [], "Alice");
      assert.equal((await send(1, [reg])).status, 400);
      assert.equal((await send(1, [threshold])).status, 200);
      for (const patch of [
        { paper: other },
        { balance: other },
        { lines: [item.lines[0], { account: "C", cents: "-50" }] },
      ])
        assert.equal(
          (
            await send(1, [
              {
                ...reg,
                payload: { ...register, items: [{ ...item, ...patch }] },
              },
            ])
          ).status,
          400,
        );
      assert.equal(
        (await send(1, [{ ...reg, target: ledger.target }])).status,
        400,
      );
      assert.equal((await send(0, [reg])).status, 403);
      assert.equal((await send(1, [reg])).status, 200);
      assert.equal((await send(0, [fixture.review(reg, "Alice")])).status, 403);
      assert.equal((await send(0, [fixture.review(reg)])).status, 200);
      const confirm = await caseFixture(eng);
      const { letter, doc, result } = confirm;
      assert.equal((await send(0, [letter])).status, 403);
      assert.equal((await send(1, [result])).status, 400);
      assert.equal((await send(1, [letter, doc])).status, 200);
      for (const patch of [
        { confirmed: "120001" },
        { evidence: [] },
        { paper: other },
        { evidence: [{ ...confirm.data.evidence[0], page: 3 }] },
      ])
        assert.equal(
          (
            await send(1, [
              { ...result, payload: { ...confirm.data, ...patch } },
            ])
          ).status,
          400,
        );
      assert.equal((await send(0, [result])).status, 403);
      assert.equal((await send(1, [result])).status, 200);
      assert.equal((await send(1, [fixture.review(result)])).status, 403);
      assert.equal(
        (await send(0, [fixture.review(result, "Alex")])).status,
        403,
      );
      assert.equal((await send(0, [fixture.review(result)])).status, 200);
      const dataClosing = assessment(fixture.paper.id);
      const finalisation = event(
        eng,
        dataClosing,
        closingTarget(eng),
        [],
        "Alice",
      );
      assert.equal((await send(0, [finalisation])).status, 403);
      assert.equal(
        (await send(1, [{ ...finalisation, target: ev.id }])).status,
        400,
      );
      for (const patch of [
        { eventsPaper: other },
        { forecastPaper: fixture.risk.id },
        { flows: [] },
        { implications: "" },
      ])
        assert.equal(
          (
            await send(1, [
              { ...finalisation, payload: { ...dataClosing, ...patch } },
            ])
          ).status,
          400,
        );
      assert.equal((await send(1, [finalisation])).status, 200);
      assert.equal((await send(1, [fixture.review(finalisation)])).status, 403);
      assert.equal(
        (await send(0, [fixture.review(finalisation, "Alice")])).status,
        403,
      );
      assert.equal((await send(0, [fixture.review(finalisation)])).status, 200);
      if (doc.payload.kind !== "doc")
        throw Error("Missing confirmation document");
      const annual = event(
        eng,
        {
          kind: "doc",
          value: {
            ...doc.payload.value,
            confirmationPages: undefined,
            annualPages: 2,
          },
        },
        uuid(),
        [],
        "Alice",
      );
      const info = {
        ...newInformation(),
        arrangements: "Meeting",
        conclusion: "Agreed",
        documents: [
          {
            ...newAnnualDocument(uuid()),
            title: "Chair letter",
            received: "2026-09-08",
            doc: annual.id,
            work: "Read and compared",
            knowledge: "Agreed",
            outcome: "Consistent" as const,
          },
        ],
      };
      const draft = {
        ...reportData(schedule.id, comparison.id),
        otherInformation: info,
        register: reg.id,
        closing: finalisation.id,
        uncertainty: "Adequate" as const,
        uncertaintyNote: "Note 3",
        cashExplanation: "Documented difference",
      };
      draft.current = { ...draft.current, financing: "50", owners: "50" };
      const report = event(eng, draft, reportTarget(eng), [], "Alice");
      assert.equal((await send(0, [report])).status, 403);
      assert.equal((await send(1, [report])).status, 400);
      assert.equal((await send(1, [annual])).status, 200);
      for (const patch of [
        {
          otherInformation: {
            ...info,
            documents: [{ ...info.documents[0], doc: doc.id }],
          },
        },
        { lead: ev.id },
        { balance: other },
        { register: other },
        { closing: other },
        { uncertainty: "Not selected" },
        { mapping: draft.mapping.slice(1) },
        { current: { ...draft.current, financing: "51" } },
        { basis: "" },
      ])
        assert.equal(
          (await send(1, [{ ...report, payload: { ...draft, ...patch } }]))
            .status,
          400,
        );
      assert.equal((await send(1, [{ ...report, target: eng }])).status, 400);
      assert.equal((await send(1, [report])).status, 200);
      assert.equal((await send(1, [fixture.review(report)])).status, 403);
      assert.equal(
        (await send(0, [fixture.review(report, "Alice")])).status,
        403,
      );
      assert.equal((await send(0, [fixture.review(report)])).status, 200);
      const estimate = event(
        eng,
        estimateData(fixture.paper.id),
        uuid(),
        [],
        "Alice",
      );
      assert.equal((await send(0, [estimate])).status, 403);
      for (const patch of [
        { paper: other },
        { paper: fixture.risk.id },
        { rate: 100 },
        { flows: ["NaN"] },
        { conclusion: "Undecided" },
      ])
        assert.equal(
          (
            await send(1, [
              {
                ...estimate,
                payload: { ...estimateData(fixture.paper.id), ...patch },
              } as Event,
            ])
          ).status,
          400,
        );
      assert.equal((await send(1, [estimate])).status, 200);
      assert.equal((await send(1, [fixture.review(estimate)])).status, 403);
      assert.equal(
        (await send(0, [fixture.review(estimate, "Alice")])).status,
        403,
      );
      assert.equal((await send(0, [fixture.review(estimate)])).status, 200);
      const revised = event(
        eng,
        { ...draft, estimates: [estimate.id] },
        report.target,
        [report.id],
        "Alice",
      );
      for (const id of [other, fixture.paper.id])
        assert.equal(
          (
            await send(1, [
              { ...revised, payload: { ...draft, estimates: [id] } },
            ])
          ).status,
          400,
        );
      assert.equal((await send(1, [revised])).status, 200);
    } finally {
      proc.kill();
    }
  },
);

test(
  "quality sync authenticates the appointee, separates partner actions and rejects early clearance",
  { timeout: 20000 },
  async () => {
    const { eng, work, start, reviewData, eqr, release } =
      await qualityFixture();
    const users = [
      ["Alex", "preparer"],
      ["Pat", "manager"],
      ["Quinn", "reviewer"],
      ["Supervisor", "reviewer"],
    ].map(([name, role]) => ({
      name,
      role,
      token: uuid(),
      engagements: [eng],
    }));
    const port = String(20000 + Math.floor(Math.random() * 20000));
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
      const send = async (i: number, e: Event) =>
        (
          await fetch("http://127.0.0.1:" + port + "/api/sync", {
            method: "POST",
            headers: { Authorization: "Bearer " + users[i].token },
            body: JSON.stringify({ eng, cursor: 0, events: [e] }),
          })
        ).status;
      for (const e of work)
        assert.equal(
          await send(e.payload.kind === "review" ? 3 : 0, e),
          200,
          e.payload.kind,
        );
      assert.equal(await send(0, { ...start, by: "Alex" }), 403);
      assert.equal(await send(2, start), 403);
      if (start.payload.kind !== "quality") throw Error();
      assert.equal(
        await send(1, {
          ...start,
          payload: {
            kind: "quality",
            record: { ...start.payload.record, reviewer: "Supervisor" },
          },
        } as Event),
        403,
      );
      assert.equal(await send(1, start), 200);
      assert.equal(await send(1, { ...release, parents: [start.id] }), 400);
      assert.equal(await send(1, { ...eqr, by: "Pat" }), 403);
      assert.equal(await send(3, eqr), 403);
      assert.equal(
        await send(2, {
          ...eqr,
          payload: {
            kind: "quality",
            record: { ...reviewData, report: uuid() },
          },
        }),
        400,
      );
      assert.equal(await send(2, eqr), 200);
      assert.equal(await send(2, { ...release, by: "Quinn" }), 403);
      assert.equal(await send(1, release), 200);
      assert.equal(await send(1, release), 200);
    } finally {
      proc.kill();
    }
  },
);
