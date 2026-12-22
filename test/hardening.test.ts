import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { request } from "node:http";
import { once } from "node:events";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { configuration } from "../configuration.mjs";
import { event, uuid, type Event } from "../src/core.ts";
import { governanceTarget, initialGovernance } from "../src/governance.ts";
import { qualityTarget } from "../src/quality.ts";
import { plan } from "./quality-fixture.ts";
import { filingFixture } from "./filing-fixture.ts";

const origin = "https://audit.example.test";
const secret = () => randomBytes(32).toString("base64");
function settings(eng: string) {
  const users = ["Alex", "Manager", "Pat", "Quinn"].map((name, i) => ({
    name,
    role: ["preparer", "reviewer", "manager", "reviewer"][i],
    token: secret(),
    engagements: [eng],
  }));
  return {
    users,
    env: {
      AUDIT_MODE: "hardened",
      AUDIT_USERS: JSON.stringify(users),
      AUDIT_DATA_KEY: secret(),
      AUDIT_ORIGINS: origin + ",tauri://localhost",
    },
  };
}
test("hardened preflight refuses unsafe settings and account ambiguity without printing credentials", () => {
  const { users, env } = settings(uuid());
  assert.equal(configuration(env).offlineHours, 24);
  assert.equal(configuration({}).mode, "evaluation");
  for (const override of [
    { AUDIT_MODE: "hardend" },
    { AUDIT_DATA_KEY: "" },
    { AUDIT_DATA_KEY: env.AUDIT_DATA_KEY + "!" },
    { AUDIT_OFFLINE_HOURS: "25" },
    { AUDIT_ORIGINS: "*" },
    { AUDIT_ORIGINS: "http://audit.example.test" },
    { AUDIT_ORIGINS: "https://someone@audit.example.test" },
    { AUDIT_ORIGINS: origin + "/path" },
    { AUDIT_USERS: "[]" },
    { AUDIT_USERS: "bad-json" },
    { AUDIT_JWKS: "https://id.example.test/jwks" },
    ...[
      { name: "Ａlex" },
      { name: "Automatic draft merge" },
      { name: "A\u200Blex" },
      { token: "weak" },
      { token: users[0].token },
      { engagements: ["all"] },
    ].map((p) => ({
      AUDIT_USERS: JSON.stringify([users[0], { ...users[1], ...p }]),
    })),
  ])
    assert.throws(() => configuration({ ...env, ...override }));
  const oidc = {
    ...env,
    AUDIT_ISSUER: "https://id.example.test",
    AUDIT_AUDIENCE: "audit",
    AUDIT_JWKS: "https://id.example.test/jwks",
    AUDIT_USERS: JSON.stringify(
      users.map(({ token, ...u }) => ({ ...u, sub: u.name })),
    ),
  };
  assert.equal(configuration(oidc).jwks, oidc.AUDIT_JWKS);
  const result = spawnSync(process.execPath, ["server.mjs", "--check-config"], {
    encoding: "utf8",
    env: { ...env, AUDIT_DB: "/missing/location/never-created.sqlite" },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    mode: "hardened",
    accounts: 4,
    authentication: "static",
    encrypted: true,
    offlineHours: 24,
    originCount: 2,
  });
  const invalid = spawnSync(
    process.execPath,
    ["server.mjs", "--check-config"],
    {
      encoding: "utf8",
      env: { ...env, AUDIT_USERS: env.AUDIT_USERS.slice(0, -2) },
    },
  );
  assert.notEqual(invalid.status, 0);
  for (const value of [env.AUDIT_DATA_KEY, ...users.map((u) => u.token)])
    assert.ok(
      !(result.stdout + result.stderr + invalid.stderr).includes(value),
    );
});

async function start(eng: string, path: string) {
  const { env, users } = settings(eng);
  const port = String(24000 + Math.floor(Math.random() * 14000));
  const config = {
    ...env,
    HOST: "127.0.0.1",
    PORT: port,
    AUDIT_DB: path,
    AUDIT_POSTGRES:
      path === ":memory:"
        ? process.env.OPENAUDIT_HARDENED_TEST_POSTGRES || ""
        : "",
    AUDIT_DATA_KEY: process.env.OPENAUDIT_HARDENED_TEST_POSTGRES
      ? process.env.AUDIT_DATA_KEY!
      : env.AUDIT_DATA_KEY,
  };
  const proc = spawn(process.execPath, ["server.mjs"], { env: config });
  const exit = once(proc, "exit");
  const ready = await Promise.race([
    once(proc.stdout, "data"),
    exit.then(() => null),
  ]);
  assert.ok(ready, "Server did not start");
  const url = "http://127.0.0.1:" + port;
  const send = (
    actor: string,
    events: Event[],
    from = origin,
    vault = true,
    route = "sync",
  ) =>
    fetch(url + "/api/" + route, {
      method: "POST",
      headers: {
        Origin: from,
        Authorization: "Bearer " + users.find((u) => u.name === actor)!.token,
        ...(vault ? { "X-OpenAudit-Vault": "unlocked" } : {}),
      },
      body: JSON.stringify({ eng, cursor: 0, events }),
    });
  return {
    send,
    url,
    config,
    stop: async () => {
      proc.kill();
      await exit;
    },
  };
}

test(
  "hardened sync enforces trusted origins, vault signal, exact author and independent dated review",
  { timeout: 30000 },
  async () => {
    const { f } = await filingFixture(),
      eng = f.eng;
    const { send, url, stop, config } = await start(eng, ":memory:");
    try {
      const auth = "Bearer " + JSON.parse(config.AUDIT_USERS)[0].token;
      const raw = (headers: Record<string, string | string[]>, data: Buffer) =>
        new Promise((done, fail) => {
          const req = request(
            url + "/api/sync",
            {
              method: "POST",
              headers: {
                Authorization: auth,
                "X-OpenAudit-Vault": "unlocked",
                ...headers,
              },
            },
            (res) => {
              res.resume();
              done(res.statusCode);
            },
          );
          req.on("error", fail);
          req.end(data);
        });
      const valid = Buffer.from(JSON.stringify({ eng, cursor: 0, events: [] }));
      assert.equal(await raw({ Authorization: [auth, auth] }, valid), 403);
      assert.equal(await raw({ "Content-Encoding": "gzip" }, valid), 415);
      const invalid = Buffer.concat([
        valid.subarray(0, -1),
        Buffer.from(',"more":"'),
        Buffer.from([255]),
        Buffer.from('"}'),
      ]);
      assert.equal(await raw({}, invalid), 400);
      const preflight = await fetch(url + "/api/sync", {
        method: "OPTIONS",
        headers: { Origin: origin },
      });
      assert.equal(preflight.status, 204);
      assert.match(
        preflight.headers.get("access-control-allow-headers")!,
        /x-openaudit-vault/,
      );
      const profile = await send("Alex", [], origin, false, "profile");
      assert.equal((await profile.json()).hardened, true);
      assert.match(
        profile.headers.get("content-security-policy")!,
        /frame-ancestors 'none'/,
      );
      assert.equal(profile.headers.get("cache-control"), "no-store");
      assert.equal(
        (await send("Alex", [], "https://elsewhere.example.test")).status,
        403,
      );
      for (const path of ["sync", "transfer", "firm", "requests"])
        assert.equal((await send("Alex", [], origin, false, path)).status, 428);
      const log = f.work;
      const root = log[0],
        source = log.find((e) => e.payload.kind === "threshold")!;
      assert.equal(
        (await send("Alex", [root, { ...source, by: "Pat" }])).status,
        403,
      );
      assert.deepEqual((await (await send("Alex", [])).json()).events, []);
      assert.equal((await send("Alex", [root, source])).status, 200);
      assert.equal((await send("Alex", [root, source])).status, 200);
      const review = event(
        eng,
        {
          kind: "review",
          revision: source.id,
          text: "Recalculated materiality.",
        },
        source.target,
        [],
        "Manager",
      );
      assert.equal(
        (await send("Manager", [{ ...review, by: "Pat" }])).status,
        403,
      );
      assert.equal(
        (
          await send("Manager", [
            { ...review, payload: { ...review.payload, text: " " } } as Event,
          ])
        ).status,
        403,
      );
      assert.equal(
        (await send("Manager", [{ ...review, at: "2020-01-01T00:00:00.000Z" }]))
          .status,
        403,
      );
      assert.equal((await send("Manager", [review])).status, 200);
      assert.equal(
        (await send("Alex", [])).headers.get("access-control-allow-origin"),
        origin,
      );
      const gov = event(
        eng,
        { ...initialGovernance(), listed: true },
        governanceTarget(eng),
        [],
        "Alex",
      );
      assert.equal((await send("Alex", [gov])).status, 200);
      const omitted = event(
        eng,
        {
          kind: "quality",
          record: {
            ...plan,
            required: false,
            reviewer: "",
            appointment: "",
            eligibility: "",
          },
        },
        qualityTarget(eng),
        [],
        "Pat",
      );
      assert.equal((await send("Pat", [omitted])).status, 403);
      assert.equal((await send("Pat", [f.start])).status, 200);
    } finally {
      await stop();
    }
  },
);

test(
  "hardened engagement supports reviewed work through partner clearance and file assembly",
  { timeout: 30000 },
  async () => {
    const { locked, f } = await filingFixture();
    const { send, stop } = await start(f.eng, ":memory:");
    try {
      for (const e of locked) {
        const result = await send(e.by, [e]);
        assert.equal(result.status, 200, e.payload.kind + " by " + e.by);
      }
      const { events, actors, grant } = await (await send("Alex", [])).json();
      assert.equal(grant.seconds, 86400);
      assert.equal(events.length, locked.length);
      for (const e of events) assert.equal(actors[e.id], e.by);
    } finally {
      await stop();
    }
  },
);

test(
  "a hardened SQLite store cannot silently reopen in evaluation mode",
  { timeout: 30000 },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "openaudit-mode-"));
    try {
      const db = join(dir, "firm.sqlite"),
        eng = uuid();
      const { send, stop, config } = await start(eng, db);
      try {
        const e = event(
          eng,
          { kind: "eng", name: "Synthetic-private-record-25", period: "FY26" },
          eng,
          [],
          "Alex",
        );
        assert.equal((await send("Alex", [e])).status, 200);
      } finally {
        await stop();
      }

      assert.ok(!(await readFile(db)).includes("Synthetic-private-record-25"));
      for (const patch of [
        { AUDIT_MODE: "evaluation" },
        { AUDIT_DATA_KEY: secret() },
      ]) {
        const result = spawnSync(process.execPath, ["server.mjs"], {
          encoding: "utf8",
          env: { ...config, ...patch },
          timeout: 5000,
        });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Incorrect database key or mode/);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
);
