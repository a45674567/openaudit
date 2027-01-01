import { test } from "node:test";
import assert from "node:assert/strict";
import { consult } from "../src/local-triage.ts";

test("research withholds questions until an unambiguous local runtime is ready", async () => {
  const model = { name: "small", size: 4096 },
    quote = "Primary listing 777",
    calls: string[] = [];
  let models: unknown[] = [];
  let output: unknown = { claims: [] };
  const fetch = async (url: string, options: RequestInit) => {
    calls.push(url);
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    if (url.endsWith("/ps")) {
      assert.equal(options.body, undefined);
      return Response.json({ models });
    }
    const data = JSON.parse(String(options.body));
    assert.equal(data.model, "small");
    assert.deepEqual(JSON.parse(data.prompt), {
      question: "Check balance",
      sources: [{ number: 1, quote }],
    });
    assert.equal(data.stream, false);
    return Response.json({ response: JSON.stringify(output) });
  };
  const ask = () =>
    consult("small", "Check balance", [quote], "disclosure", fetch);
  for (const a of [
    [],
    [model, model],
    [{ ...model, size: 0 }],
    [{ ...model, remote_host: "external" }],
    [{ ...model, remote_model: "proxy" }],
  ]) {
    models = a;
    await assert.rejects(ask, /offline runtime/);
  }
  assert.ok(calls.every((u) => u === "http://127.0.0.1:11434/api/ps"));
  models = [model];
  const claim = {
    source: 1,
    excerpt: "Primary listing",
    note: "Check the period",
  };
  for (const invalid of [
    { ...claim, source: 2 },
    { ...claim, excerpt: "Primary listing 999" },
    { ...claim, code: "ignored" },
    { ...claim, note: " " },
  ]) {
    output = { claims: [claim, invalid] };
    await assert.rejects(ask, /citation/);
  }
  output = { claims: [] };
  assert.deepEqual(await ask(), []);
  output = { claims: [claim] };
  assert.deepEqual(await ask(), [claim]);
  assert.ok(
    calls.every((u) =>
      /^http:\/\/127\.0\.0\.1:11434\/api\/(ps|generate)$/.test(u),
    ),
  );
});
