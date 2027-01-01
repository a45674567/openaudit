// Exercise the built service worker against a disposable, local cache.
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { runInNewContext } from "node:vm";

const script = readFileSync("dist/sw.js", "utf8");
const entry = readFileSync("dist/index.html", "utf8").match(
  /src="(\/assets\/index-[^"]+\.js)"/,
)[1];
assert.ok(
  statSync("dist" + entry).size < 1800000,
  "Check for eager workflow imports",
);
const stores = new Map();
const caches = {
  keys: async () => [...stores.keys()],
  delete: async (key) => stores.delete(key),
  async open(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    const files = stores.get(name);
    return {
      match: async (path) => files.get(path)?.clone(),
      put: async (path, response) => files.set(path, response),
    };
  },
};
const requested = [];
function load(source, fail = "") {
  const self = { clients: { claim() {} } };
  runInNewContext(source, {
    self,
    caches,
    Response,
    fetch: async (path) => {
      requested.push(path);
      return new Response(path, { status: path === fail ? 503 : 200 });
    },
  });
  function wait(handler) {
    let operation;
    handler({ waitUntil: (p) => (operation = p) });
    return operation;
  }
  return {
    install: () => wait(self.oninstall),
    activate: () => wait(self.onactivate),
  };
}
const first = load(script);
await first.install();
await first.activate();
assert.ok(
  requested.includes(entry) && requested.some((path) => path.endsWith(".wasm")),
);
const [previous] = await caches.keys();
const newer = script
  .replace('"oa-v2-', '"oa-v2-update-')
  .replace(/("\/index.html",")[a-f0-9]+/, "$1changed");
requested.length = 0;
await assert.rejects(
  load(newer, "/index.html").install(),
  /Offline resource unavailable/,
);
assert.ok(stores.has(previous));
requested.length = 0;
const update = load(newer);
await update.install();
assert.deepEqual(requested, ["/index.html"]);
await update.activate();
assert.equal(stores.size, 1);
assert.ok(!stores.has(previous));
console.log(
  "Entry budget, offline update rollback and unchanged asset reuse passed",
);
