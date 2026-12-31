import assert from "node:assert/strict";
import test from "node:test";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { readyPort } from "./server-start.ts";
import { event, uuid } from "../src/core.ts";
import { paper } from "../src/pilot.ts";
import {
  validateWorkbenchLinks,
  resolutionKey,
} from "../src/workbench-links.ts";
import { configuration } from "../server/configuration.mjs";
import { collaboration } from "../server/devices.mjs";

const device = (label: string) => ({ label, revoked: false, token: uuid() });
test("administrator requires explicit delegation and a manager account", () => {
  for (const [role, deviceAdmin] of [
    ["preparer", true],
    ["manager", "true"],
    ["client", true],
    ["reviewer", true],
  ])
    assert.throws(
      () =>
        configuration({
          AUDIT_USERS: JSON.stringify([
            { name: "Test", role, deviceAdmin, token: uuid(), engagements: [] },
          ]),
        }),
      /manager/,
    );
});
test("documented conflict resolution refers to distinct versions of the same paper", () => {
  const eng = uuid(),
    id = uuid();
  const make = (title: string, parents: string[] = []) =>
    event(eng, paper(title, "Inspect"), id, parents, "Alex");
  const a = make("A"),
    b = make("B"),
    c = make("C", [a.id, b.id]);
  const check = (start: string, reason: string) => {
    c.extensions = { [resolutionKey]: { start, reason } };
    validateWorkbenchLinks([a, b, c]);
  };
  check(b.id, "Reconciled sampled dates");
  assert.throws(() => check(uuid(), "Unknown parent"));
  assert.throws(() => check(a.id, "  "));
  b.target = uuid();
  assert.throws(() => check(a.id, "Wrong workpaper"));
  b.target = id;
  c.parents = [a.id, a.id];
  assert.throws(() => check(a.id, "Repeated parent"));
});
test("advisory reservations expire without relying on a workstation clock", async () => {
  let clock = 1000;
  const db = { prepare: () => ({ all: () => [{ id: uuid() }] }) };
  const service = collaboration(db, {}, [], () => clock);
  const eng = uuid(),
    target = uuid(),
    user = { name: "Preparer", role: "preparer" };
  const task = (action: string, label: string) =>
    service.reserve(
      { ...user, device: label },
      { eng, target, action },
      (status: number, data: unknown) => ({ status, data }),
      async () => ({
        event: JSON.stringify(
          event(eng, paper("Trial", "Check"), target, [], user.name),
        ),
      }),
      false,
    );
  assert.equal((await task("reserve", "One")).data.booking.mine, true);
  clock += 899999;
  assert.equal((await task("reserve", "Two")).data.booking.mine, false);
  clock++;
  assert.equal((await task("check", "Two")).data.booking, null);
  assert.equal((await task("reserve", "Two")).data.booking.mine, true);
});
test("live device withdrawal persists, isolates credentials, releases holds and excludes secrets", async () => {
  const dir = mkdtempSync(join(tmpdir(), "oa-credentials-"));
  const eng = uuid(),
    d = device("Laptop"),
    spare = device("Desk"),
    manager = device("Office");
  const accounts = [
    {
      name: "Principal",
      role: "manager",
      deviceAdmin: true,
      devices: [manager],
      engagements: [eng],
    },
    {
      name: "Auditor",
      role: "preparer",
      devices: [d, spare],
      engagements: [eng],
    },
    { name: "Reviewer", role: "reviewer", token: uuid(), engagements: [eng] },
    { name: "Supervisor", role: "manager", token: uuid(), engagements: [eng] },
    { name: "Client", role: "client", token: uuid(), engagements: [eng] },
  ];
  const env = {
    ...process.env,
    PORT: "0",
    HOST: "127.0.0.1",
    AUDIT_DB: join(dir, "server.sqlite"),
    AUDIT_DATA_KEY:
      process.env.AUDIT_DATA_KEY || randomBytes(32).toString("base64"),
    AUDIT_USERS: JSON.stringify(accounts),
  };
  const desk = event(eng, paper("Inventory", "Inspect"), uuid(), [], "Auditor");
  let old = "";
  try {
    for (const restart of [false, true]) {
      if (restart && !env.AUDIT_POSTGRES) {
        const archive = join(dir, "withdrawn.oabackup"),
          restored = join(dir, "restored.sqlite");
        const options = {
          env: { ...env, AUDIT_BACKUP_KEY: randomBytes(32).toString("base64") },
        };
        execFileSync(
          process.execPath,
          ["backup.mjs", "create", env.AUDIT_DB, "-o", archive],
          options,
        );
        execFileSync(
          process.execPath,
          ["backup.mjs", "restore", archive, "-o", restored],
          options,
        );
        env.AUDIT_DB = restored;
      }
      const proc = spawn(process.execPath, ["server.mjs"], { env });
      try {
        const port = await readyPort(proc);
        const send = async (
          path: string,
          body: object,
          token = manager.token,
          code = 200,
        ) => {
          const r = await fetch("http://127.0.0.1:" + port + "/api/" + path, {
            method: "POST",
            headers: { Authorization: "Bearer " + token },
            body: JSON.stringify(body),
          });
          assert.equal(r.status, code, path);
          const text = await r.text();
          for (const value of [d.token, spare.token, manager.token])
            assert(!text.includes(value));
          return JSON.parse(text);
        };
        const list = async () =>
          (await send("devices", { action: "list" })).devices;
        const row = (rows: any[], label: string) =>
          rows.find((r) => r.label === label);
        const handle = row(await list(), "Laptop");
        const hold = (action: string, token: string, code = 200) =>
          send(
            "reservations",
            { eng, target: desk.target, action },
            token,
            code,
          );
        const ban = (id: string, code = 200) =>
          send(
            "devices",
            { action: "revoke", id, reason: "Exercise" },
            manager.token,
            code,
          );
        if (restart) {
          assert.notEqual(handle.id, old);
          await ban(old, 409);
          assert.equal(handle.audit.reason, "Exercise");
          assert.equal(handle.audit.by, "Principal");
        } else {
          assert.equal(handle.revoked, false);
          old = handle.id;
          for (const token of [
            d.token,
            accounts[2].token!,
            accounts[3].token!,
            accounts[4].token!,
          ])
            await send("devices", { action: "list" }, token, 403);
          await ban(row(await list(), "Office").id, 403);
          await send(
            "sync",
            {
              eng,
              cursor: 0,
              events: [
                event(
                  eng,
                  { kind: "eng", name: "Example", period: "2027" },
                  eng,
                  [],
                  "Auditor",
                ),
                desk,
              ],
            },
            d.token,
          );
          await send(
            "reservations",
            { eng: uuid(), target: desk.target, action: "check" },
            spare.token,
            403,
          );
          assert.equal((await hold("reserve", d.token)).booking.mine, true);
          assert.equal(
            (await hold("reserve", spare.token)).booking.mine,
            false,
          );
          await hold("release", spare.token, 403);
          await hold("reserve", accounts[2].token!, 403);
          await hold("release", manager.token);
          const incomplete = event(
            eng,
            desk.payload,
            desk.target,
            [desk.id, uuid()],
            "Auditor",
          );
          await send(
            "sync",
            { eng, cursor: 0, events: [incomplete] },
            d.token,
            400,
          );
          incomplete.extensions = {
            [resolutionKey]: { start: desk.id, reason: "Missing alternate" },
          };
          await send(
            "sync",
            { eng, cursor: 0, events: [incomplete] },
            d.token,
            400,
          );
          await hold("reserve", d.token);
          await ban(old);
          assert.equal((await hold("check", spare.token)).booking, null);
        }
        for (const route of [
          "profile",
          "sync",
          "transfer",
          "requests",
          "firm",
          "reservations",
          "rollover",
          "devices",
        ])
          assert.equal((await send(route, { eng }, d.token, 403)).denied, true);
        assert.equal((await send("profile", {}, spare.token)).device, "Desk");
        assert.equal(
          (await send("sync", { eng, cursor: 0, events: [] }, spare.token))
            .events.length,
          2,
        );
        assert.equal(row(await list(), "Laptop").revoked, true);
      } finally {
        if (proc.exitCode === null && proc.signalCode === null) {
          const exited = once(proc, "exit");
          proc.kill();
          await exited;
        }
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
