import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { restore, snapshot } from "../src/archive.ts";
import { event, uuid } from "../src/core.ts";
test("archive validates hashes and rejects unsupported versions and broken evidence links", async () => {
  const eng = uuid(),
    ev = event(
      eng,
      { kind: "eng", name: "Test", period: "FY26" },
      eng,
      [],
      "Tester",
    );
  const pack = await snapshot([ev]);
  const file = (bytes: Uint8Array) => new File([bytes], "example.audit");
  assert.deepEqual(await restore(file(pack)), [ev]);
  const zip = await JSZip.loadAsync(pack);
  zip.file("audit-trail.jsonl", "tamper");
  await assert.rejects(
    async () => restore(file(await zip.generateAsync({ type: "uint8array" }))),
    /Fingerprint/,
  );
  zip.file("manifest.json", '{"version":"2"}');
  await assert.rejects(
    async () => restore(file(await zip.generateAsync({ type: "uint8array" }))),
    /Unsupported/,
  );
  const broken = event(
    eng,
    {
      kind: "decision",
      value: { status: "Matched", reason: "test", links: [{ doc: uuid() }] },
    },
    uuid(),
    [],
    "Tester",
  );
  await assert.rejects(
    async () => restore(file(await snapshot([ev, broken]))),
    /Broken reference/,
  );
});
