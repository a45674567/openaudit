import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import { readyPort } from "./server-start.ts";
import { uuid } from "../src/core.ts";
import { checkReceipt, receiptKey, requestList } from "../src/intake.ts";
import { readSubmission } from "../server/portal.mjs";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";

const files = ["Stock", "Count"].map((name) => ({
  name: name + ".pdf",
  data: Buffer.from("%PDF-" + name).toString("base64"),
}));
const documents = files.map(({ name, data }) => ({
  value: {
    name,
    hash: createHash("sha256")
      .update(Buffer.from(data, "base64"))
      .digest("hex"),
    supplier: "Synthetic",
    invoice: "",
    currency: "AUD",
    date: "",
    cents: 0,
    abn: "",
    gst: "",
    engine: "Synthetic",
    confirmationPages: 1,
  },
  info: {
    kind: "Unclassified",
    pages: 1,
    inspected: 1,
    skipped: [],
    truncated: false,
    warnings: [],
    lines: [],
  },
}));
test("saved request lists reject account data, duplicate titles and oversized lists", () => {
  const list = {
    format: "org.openaudit.request-list/1",
    titles: ["Stock", "Count"],
  };
  assert.deepEqual(requestList.parse(list), list);
  assert.throws(() => requestList.parse({ ...list, recipient: "Client" }));
  for (const titles of [
    [],
    ["Stock", " stock "],
    Array.from({ length: 26 }, (_, i) => String(i)),
  ])
    assert.throws(() => requestList.parse({ ...list, titles }));
});
test("recovery checks names, order, bytes and expected acknowledgement", () => {
  const detail = {
    files: documents.map(({ value: { name, hash } }) => ({ name, hash })),
  };
  const read = (data: unknown, d = detail) =>
    readSubmission(d, JSON.stringify(data), "Client");
  assert.deepEqual(read(files).files, files);
  assert.throws(() => read(files.toReversed()));
  assert.throws(() => read([files[0], { ...files[1], name: "another.pdf" }]));
  assert.throws(() => read(files, { ...detail, requireAcknowledgement: true }));
});
test("client isolation, deliberate resubmission and transactional portal acceptance", async () => {
  const eng = uuid(),
    other = uuid();
  const users = ["preparer", "client", "client", "reviewer", "manager"].map(
    (role, i) => ({
      role,
      name: "Test " + i,
      token: uuid(),
      engagements: i === 0 ? [eng, other] : [eng],
    }),
  );
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: "0",
      HOST: "127.0.0.1",
      AUDIT_DB: ":memory:",
      AUDIT_USERS: JSON.stringify(users),
      AUDIT_DATA_KEY:
        process.env.AUDIT_DATA_KEY || randomBytes(32).toString("base64"),
    },
  });
  try {
    const port = await readyPort(child);
    async function call(
      index: number,
      action: string,
      data = {},
      status = 200,
    ) {
      const sync = action === "sync";
      const res = await fetch(
        "http://127.0.0.1:" + port + "/api/" + (sync ? "sync" : "requests"),
        {
          method: "POST",
          headers: { Authorization: "Bearer " + users[index].token },
          body: JSON.stringify({
            eng,
            ...(sync ? { cursor: 0, events: [] } : { action }),
            ...data,
          }),
        },
      );
      if (status)
        assert.equal(res.status, status, action + " returned " + res.status);
      return status === 200 ? res.json() : res.status;
    }
    const batch = {
      batch: uuid(),
      titles: ["Inventory", "Shipping"],
      recipient: "Test 1",
      due: "2027-07-01",
      requireAcknowledgement: true,
    };
    await call(0, "batch", { ...batch, eng: other }, 400);
    await call(0, "batch", { ...batch, titles: ["One", " one "] }, 400);
    await call(3, "batch", batch, 403);
    assert.deepEqual(await call(0, "list"), []);
    const {
      ids: [id, next],
    } = await call(0, "batch", batch);
    await call(0, "batch", batch, 409);
    assert.equal((await call(1, "list")).length, 2);
    assert.deepEqual(await call(2, "list"), []);
    await call(0, "message", { id, eng: other, text: "test" }, 403);
    await call(2, "message", { id, text: "test" }, 403);
    await call(3, "message", { id, text: "test" }, 403);
    await call(0, "remind", { id });
    await call(4, "remind", { id }, 409);
    await call(1, "message", { id, text: "Which site?", by: "spoof" });
    await call(4, "message", { id, text: "Test site" });
    const item = async () =>
      (await call(1, "list")).find((v: { id: string }) => v.id === id);
    const request = await item();
    assert.deepEqual(
      request.messages.map((m: { by: string }) => m.by),
      ["Test 1", "Test 4"],
    );
    assert.equal(request.reminders.length, 1);
    const upload = { id, files, confirm: true, signedBy: "Test 1" };
    await call(2, "submit", upload, 403);
    await call(1, "submit", { ...upload, confirm: false }, 400);
    await call(1, "submit", { ...upload, signedBy: "Test 2" }, 400);
    await call(1, "submit", upload);
    const old = (await item()).submission;
    await call(0, "reject", { id, submission: old, reason: "Recheck both" });
    const returned = await item();
    assert.equal(returned.acknowledgement, undefined);
    assert.equal(returned.rejections[0].acknowledgement.by, "Test 1");
    await call(0, "download", { id }, 403);
    await call(1, "submit", { id, files }, 400);
    await call(1, "submit", upload);
    const submission = (await item()).submission;
    const accept = { id, submission, documents };
    await call(
      0,
      "message",
      { id, text: "Stale message", submission: old },
      409,
    );
    await call(0, "accept", { ...accept, submission: old }, 409);
    await call(
      0,
      "accept",
      { ...accept, documents: [documents[0], { ...documents[1], info: {} }] },
      400,
    );
    await call(
      0,
      "accept",
      { ...accept, documents: documents.toReversed() },
      400,
    );
    await call(0, "accept", { id, submission }, 400);
    assert.equal((await item()).status, "Submitted");
    assert.deepEqual((await call(0, "sync")).events, []);
    const results = await Promise.all(
      [0, 4].map((i) => call(i, "accept", accept, 0)),
    );
    assert.deepEqual(results.sort(), [200, 403]);
    const received = await item();
    assert.equal(received.status, "Received");
    await call(1, "message", { id, submission, text: "Late" }, 403);
    const events = (await call(0, "sync")).events;
    assert.equal(events.length, 2);
    for (const [i, e] of events.entries()) {
      assert.equal(e.payload.value.data, files[i].data);
      assert.equal(e.payload.value.confirmationPages, undefined);
      assert.equal(checkReceipt(e).submission, submission);
      assert.equal(e.by, received.receivedBy);
      assert.equal(checkReceipt(e).acknowledgement?.by, "Test 1");
    }
    validateWorkbenchLinks(events);
    assert.throws(
      () => validateWorkbenchLinks([events[0]]),
      /Missing client attachment/,
    );
    const forged = structuredClone(events[0]);
    forged.id = uuid();
    await call(0, "sync", { events: [forged] }, 403);
    forged.extensions[receiptKey].files[0].hash = "a".repeat(64);
    assert.throws(() => validateWorkbenchLinks([forged]));
    await call(1, "submit", { ...upload, id: next });
    const duplicate = (await call(1, "list")).find(
      (r: { id: string }) => r.id === next,
    );
    await call(
      0,
      "accept",
      { id: next, submission: duplicate.submission, documents },
      409,
    );
    assert.equal((await call(0, "sync")).events.length, 2);
  } finally {
    child.kill();
  }
});
