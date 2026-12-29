import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { exercisePack, parseMarker, deliver } from "../src/drill.ts";
test("synthetic markers are inert and contain no document fields or external resources", async () => {
  const marker = "request-" + crypto.randomUUID();
  const zip = await JSZip.loadAsync(
    await exercisePack(marker, "http://localhost:4173"),
  );
  const card = await zip.file("SYNTHETIC-EXERCISE.txt")!.async("string");
  assert.ok(card.includes("#exercise/" + marker));
  assert.ok(!/<script|<img|<iframe|https:\/\//.test(card));
  assert.throws(() => parseMarker(marker + "?user=demo"));
  assert.throws(() => parseMarker("actual-secret"));
  assert.ok(zip.file("Synthetic requests.txt"));
});
test("demo delivery is opt-in, bounded and uses no cookies, redirects or body", async () => {
  let count = 0;
  const marker = "evidence-" + crypto.randomUUID();
  const send = async (path: string, opts: RequestInit) => {
    count++;
    assert.equal(path, "/exercise/events/" + marker);
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.redirect, "error");
    assert.equal(opts.body, undefined);
    return new Response(null, { status: 503 });
  };
  assert.equal(await deliver(marker, false, send), false);
  assert.equal(count, 0);
  assert.equal(await deliver(marker, true, send), false);
  assert.equal(count, 3);
});
