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

test("portable format retains extension metadata and detects revision cycles", async () => {
  const eng = uuid();
  const root = {
    ...event(
      eng,
      { kind: "eng", name: "Test", period: "FY26" },
      eng,
      [],
      "Tester",
    ),
    extensions: { "example.org": { locale: "en-AU" } },
  };
  const file = async (events: (typeof root)[] | ReturnType<typeof event>[]) =>
    new File([await snapshot(events)], "test.audit");
  const [copy] = await restore(await file([root]));
  assert.deepEqual(copy, root);
  const a = event(
    eng,
    {
      kind: "plan",
      materiality: "",
      risk: "",
      assertion: "",
      procedure: "",
      conclusion: "",
    },
    eng,
    [],
    "Tester",
  );
  const b = event(eng, a.payload, eng, [a.id], "Tester");
  a.parents.push(b.id);
  await assert.rejects(async () => restore(await file([root, a, b])), /Cyclic/);
});

test("portable import enforces stored ZIP entries before parsing content", async () => {
  const eng = uuid(),
    source = event(
      eng,
      { kind: "eng", name: "Test", period: "2026" },
      eng,
      [],
      "Tester",
    );
  const original = await snapshot([source]);
  const zip = await JSZip.loadAsync(original);
  const load = (data: Uint8Array<ArrayBuffer>) =>
    restore(new File([data], "input.audit"));
  const packed = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
  });
  await assert.rejects(load(packed), /stored ZIP/);
  const changed = original.slice();
  const header = new DataView(
    changed.buffer,
    changed.byteOffset,
    changed.byteLength,
  );
  const directory = header.getUint32(changed.length - 6, true);
  const local = header.getUint32(directory + 42, true);
  changed[local + 30] = 0;
  await assert.rejects(load(changed), /stored ZIP/);
  const duplicate = new JSZip();
  duplicate.file("one.json", "a");
  duplicate.file("two.json", "b");
  const bytes = await duplicate.generateAsync({ type: "uint8array" });
  const sameName = new Uint8Array(
    Buffer.from(
      Buffer.from(bytes).toString("latin1").replaceAll("two.json", "one.json"),
      "latin1",
    ),
  );
  await assert.rejects(load(sameName), /stored ZIP/);
  assert.deepEqual(await load(original), [source]);
});

test("legacy manifests preserve original identity and extensions on re-export", async () => {
  const eng = uuid();
  const record = {
    ...event(
      eng,
      { kind: "eng", name: "Synthetic", period: "FY26" },
      eng,
      [],
      "Casey",
    ),
    extensions: { "org.example.test": { sequence: 12 } },
  };
  const raw = await snapshot([record]);
  for (const version of [
    "0.1",
    "0.2",
    ...Array.from({ length: 22 }, (_, i) => "1." + i),
  ]) {
    const zip = await JSZip.loadAsync(raw);
    const m = JSON.parse(await zip.file("manifest.json")!.async("string"));
    m.version = version;
    if (version.startsWith("0."))
      for (const path of Object.keys(m.files))
        if (path.endsWith(".json")) {
          delete m.files[path];
          zip.remove(path);
        }
    zip.file("manifest.json", JSON.stringify(m));
    const read = await restore(
      new File([await zip.generateAsync({ type: "uint8array" })], "old.audit"),
    );
    assert.deepEqual(read, [record]);
    const out = await JSZip.loadAsync(await snapshot(read));
    assert.equal(
      JSON.parse(await out.file("manifest.json")!.async("string")).version,
      "1.0",
    );
  }
});

import { inspectArchive, verifyCopy } from "../src/archive.ts";
test("verified 2.0 copies preserve extension metadata and reject lossy fields", async () => {
  const eng = uuid();
  const source = event(
    eng,
    { kind: "eng", name: "Synthetic inventory", period: "2027" },
    eng,
    [],
    "Alex",
  );
  source.extensions = {
    "org.example.pilot": { quantity: 20, labels: ["Count"], reviewed: false },
  };
  const before = structuredClone(source);
  const data = await verifyCopy([source]);
  const { events, version } = await inspectArchive(
    new File([data], "copy.audit"),
    true,
  );
  assert.equal(version, "2.0");
  assert.deepEqual(events, [before]);
  assert.deepEqual(source, before);
  const unknown = {
    ...source,
    unexpected: "Field that a schema parser might discard",
  };
  const raw = await snapshot([unknown]);
  await assert.rejects(
    inspectArchive(new File([raw], "unknown.audit"), true),
    /would change/,
  );
  await assert.rejects(verifyCopy([unknown]), /would change/);
  await assert.rejects(
    verifyCopy([
      {
        ...source,
        extensions: { "org.example.amount": Number.MAX_SAFE_INTEGER + 1 },
      },
    ]),
    /would change/,
  );
});
