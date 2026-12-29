import test from "node:test";
import assert from "node:assert/strict";
import { topics, suggest } from "../src/contracts.ts";
import { claimsTarget, initialClaims } from "../src/claims.ts";
import { event, uuid, type Event } from "../src/core.ts";
import { snapshot, restore } from "../src/archive.ts";
import { hash, encode } from "../src/bytes.ts";
import JSZip from "jszip";
test("local rules surface all eight categories and preserve ambiguity", () => {
  const examples = [
    "debt covenant",
    "related party",
    "termination",
    "indemnity",
    "regulatory obligation",
    "subsequent event",
    "contingent payment",
    "guarantee",
  ];
  examples.forEach((text, i) => assert.ok(suggest(text).includes(topics[i])));
  assert.deepEqual(suggest("debt covenant and guarantee"), [
    topics[0],
    topics[7],
  ]);
  assert.deepEqual(suggest("ordinary postage"), []);
});
test("1.21 contract link survives earlier 1.20 features and rejects downgrade or mismatched evidence", async () => {
  const eng = uuid(),
    by = "Jordan",
    raw = new TextEncoder().encode("%PDF-1.7\nsynthetic"),
    value = {
      supplier: "",
      name: "loan.pdf",
      engine: "PDF.js",
      date: "",
      invoice: "",
      abn: "",
      gst: "",
      currency: "",
      cents: 0,
      data: encode(raw),
      hash: await hash(raw),
    };
  const doc = event(
    eng,
    { kind: "doc", value: { ...value, contractPages: 2 } },
    uuid(),
    [],
    by,
  );
  const anchor = {
    doc: doc.id,
    hash: value.hash,
    paragraph: 1,
    region: { page: 2, x: 0, y: 0, w: 0.3, h: 0.1 },
    topic: topics[0],
    quote: "Debt covenant",
    reason: "Check ratio",
    kind: "register" as const,
    link: null,
  };
  const history = [
    event(eng, { kind: "eng", name: "Test", period: "FY26" }, eng, [], by),
    event(
      eng,
      { kind: "doc", value: { ...value, servicePages: 2 } },
      uuid(),
      [],
      by,
    ),
    doc,
  ];
  const make = (change = {}) =>
    event(
      eng,
      { ...initialClaims(), contracts: [{ ...anchor, ...change }] },
      claimsTarget(eng),
      [],
      by,
    );
  async function read(events: Event[]) {
    return restore(new File([await snapshot(events)], "case.audit"));
  }
  const events = [...history, make()];
  assert.deepEqual(await read(events), events);
  for (const change of [
    { doc: history[1].id },
    { hash: "0".repeat(64) },
    { region: { ...anchor.region, page: 3 } },
    { kind: "risk", link: uuid() },
    { reason: " " },
  ])
    await assert.rejects(async () => read([...history, make(change)]));
  const z = await JSZip.loadAsync(await snapshot(events));
  const m = JSON.parse(await z.file("manifest.json")!.async("string"));
  assert.equal(m.version, "1.21");
  z.file("manifest.json", JSON.stringify({ ...m, version: "1.20" }));
  await assert.rejects(
    restore(
      new File([await z.generateAsync({ type: "uint8array" })], "old.audit"),
    ),
    /1.21/,
  );
});

test(
  "contract sync rejects mislinked findings and prevents lossy legacy pulls",
  { timeout: 30000 },
  async () => {
    const { spawn } = await import("node:child_process"),
      { once } = await import("node:events");
    const eng = uuid(),
      by = "Morgan",
      token = uuid(),
      port = String(45000 + Math.floor(Math.random() * 3000));
    const child = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        PORT: port,
        HOST: "127.0.0.1",
        AUDIT_DB: ":memory:",
        AUDIT_POSTGRES: "",
        AUDIT_USERS: JSON.stringify([
          { name: by, token, role: "manager", engagements: [eng] },
        ]),
      },
    });
    const exited = once(child, "exit");
    try {
      assert.ok(
        await Promise.race([
          once(child.stdout, "data"),
          exited.then(() => null),
        ]),
      );
      const post = (events: Event[], contracts = true) =>
        fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + token },
          body: JSON.stringify({ eng, events, cursor: 0, contracts }),
        });
      const raw = new TextEncoder().encode("%PDF-1.7\nSynthetic agreement");
      const doc = event(
        eng,
        {
          kind: "doc",
          value: {
            name: "loan.pdf",
            hash: await hash(raw),
            data: encode(raw),
            contractPages: 1,
            engine: "PDF.js",
            supplier: "",
            date: "",
            invoice: "",
            cents: 0,
            gst: "",
            currency: "",
            abn: "",
          },
        },
        uuid(),
        [],
        by,
      );
      assert.equal(
        (
          await post([
            event(
              eng,
              { kind: "eng", name: "Test", period: "FY26" },
              eng,
              [],
              by,
            ),
            doc,
          ])
        ).status,
        200,
      );
      const finding = {
        doc: doc.id,
        hash: await hash(raw),
        paragraph: 1,
        region: { page: 1, x: 0, y: 0, w: 0.2, h: 0.2 },
        topic: topics[0],
        quote: "Debt covenant",
        reason: "Check coverage",
        kind: "register" as const,
        link: null,
      };
      const edit = (doc: string) =>
        event(
          eng,
          { ...initialClaims(), contracts: [{ ...finding, doc }] },
          claimsTarget(eng),
          [],
          by,
        );
      assert.ok(!(await post([edit(uuid())])).ok);
      const saved = edit(doc.id);
      assert.equal((await post([saved])).status, 200);
      assert.equal((await post([], false)).status, 426);
      assert.deepEqual((await (await post([])).json()).events.at(-1), saved);
    } finally {
      child.kill();
      await exited;
    }
  },
);
