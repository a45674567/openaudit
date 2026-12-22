import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { event, uuid } from "../src/core.ts";

const key = () => randomBytes(32).toString("base64");
const container = process.env.OPENAUDIT_RECOVERY_CONTAINER;
const pg = !!container;
const origin = "https://firm.example.test";
const eng = uuid(),
  firm = uuid(),
  actor = "Jamie Lee",
  pdf = Buffer.from("%PDF-1.4\nRecovery test").toString("base64");
const accounts = [
  {
    name: actor,
    token: key(),
    engagements: [eng],
    role: "manager",
    qualityRole: "director",
    qualityFirm: firm,
  },
  { name: "Customer", token: key(), engagements: [eng], role: "client" },
  { name: "Other", token: key(), engagements: [uuid()], role: "manager" },
];
const config = {
  AUDIT_MODE: "hardened",
  AUDIT_ORIGINS: origin,
  AUDIT_DATA_KEY: key(),
  AUDIT_USERS: JSON.stringify(accounts),
};
const backupKey = key();
async function server(path: string, recovering = false) {
  const port = String(50000 + Math.floor(Math.random() * 5000));
  const proc = spawn(
    process.execPath,
    recovering ? ["server.mjs", "--require-existing"] : ["server.mjs"],
    {
      env: {
        ...process.env,
        ...config,
        HOST: "127.0.0.1",
        PORT: port,
        AUDIT_DB: pg ? "" : path,
        AUDIT_POSTGRES: pg ? path : "",
      },
    },
  );
  const exit = once(proc, "exit");
  const started = await Promise.race([
    once(proc.stdout, "data"),
    exit.then(() => null),
  ]);
  assert.ok(started, "Server startup failed");
  return {
    async post(path: string, body: object, account = 0, status = 200) {
      const res = await fetch("http://127.0.0.1:" + port + "/api/" + path, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + accounts[account].token,
          "X-OpenAudit-Vault": "unlocked",
          Origin: origin,
        },
        body: JSON.stringify({ eng, ...body }),
      });
      assert.equal(res.status, status, path);
      return res.json();
    },
    async close() {
      proc.kill();
      await exit;
    },
  };
}

test(
  (pg ? "PostgreSQL" : "SQLite") +
    " encrypted recovery restores the full server and stops diverged replicas",
  { timeout: 90000 },
  async (t) => {
    const folder = mkdtempSync(join(tmpdir(), "oa-drill-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const path = (name: string) => join(folder, name);
    if (!pg) {
      const missing = path("missing.sqlite");
      const start = spawnSync(
        process.execPath,
        ["server.mjs", "--require-existing"],
        {
          env: {
            ...process.env,
            ...config,
            AUDIT_DB: missing,
            AUDIT_POSTGRES: "",
          },
          timeout: 5000,
        },
      );
      assert.equal(start.status, 1);
      assert.ok(!existsSync(missing));
    }
    const archive = path("backup.oabackup"),
      output = path(pg ? "new.dump" : "new.sqlite"),
      input = path(pg ? "source.dump" : "source.sqlite");
    function cli(args: string[], success = true, env = {}) {
      const result = spawnSync(process.execPath, ["backup.mjs", ...args], {
        encoding: "utf8",
        env: { ...process.env, ...config, AUDIT_BACKUP_KEY: backupKey, ...env },
      });
      assert.equal(
        result.status,
        success ? 0 : 1,
        args[0] + " " + result.stderr,
      );
      for (const secret of [
        actor,
        config.AUDIT_DATA_KEY,
        backupKey,
        accounts[0].token,
      ])
        assert.ok(!(result.stdout + result.stderr).includes(secret));
      return success ? JSON.parse(result.stdout) : null;
    }
    const sql = (db: string) =>
      process.env.AUDIT_POSTGRES!.replace(/\/[^/]+$/, "/" + db);
    const source = await server(pg ? sql("rehearsal") : input);
    const root = event(
      eng,
      { kind: "eng", name: "Private entity", period: "FY26" },
      eng,
      [],
      actor,
    );
    const plan = event(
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
      actor,
    );
    const journal = JSON.parse(readFileSync("examples/firm.json", "utf8"))
      .entries[0];
    const firmBody = { firm, cursor: 0, last: null, pending: [journal] };
    const transfer = { id: uuid(), hash: "a".repeat(64), length: 4 };
    const extra = () =>
      event(
        eng,
        { kind: "eng", name: "New revision", period: "FY26" },
        eng,
        [],
        actor,
      );
    const initial = { cursor: 0, events: [] };
    let request, before, later;
    const docker = (...args: string[]) =>
      execFileSync("docker", ["exec", container!, ...args]);
    try {
      before = await source.post("sync", { cursor: 0, events: [root, plan] });
      assert.equal(before.last, plan.id);
      await source.post("firm", firmBody);
      request = await source.post("requests", {
        action: "request",
        title: "Invoice",
        recipient: "Customer",
        due: "2027-01-01",
      });
      await source.post(
        "requests",
        { action: "submit", id: request.id, name: "Invoice.pdf", data: pdf },
        1,
      );
      await source.post("transfer", {
        action: "write",
        ...transfer,
        part: 0,
        data: "YWJj",
      });
      if (pg)
        writeFileSync(
          input,
          docker("pg_dump", "-U", "postgres", "-Fc", "rehearsal"),
        );
      else assert.ok(statSync(input + "-wal").size > 0);
      const command = pg ? "pack-postgres" : "create";
      const create = [command, input, "--output", archive];
      cli(create, false, { AUDIT_BACKUP_KEY: config.AUDIT_DATA_KEY });
      const result = cli(create);
      if (!pg)
        assert.deepEqual(result.counts, {
          changes: 2,
          drafts: 1,
          requests: 1,
          transfer_parts: 1,
          firm_records: 1,
        });
      const bytes = readFileSync(archive);
      assert.ok(!bytes.includes(actor) && !bytes.includes(eng));
      if (process.platform !== "win32")
        assert.equal(statSync(archive).mode & 0o777, 0o600);
      cli(create, false);
      assert.deepEqual(readFileSync(archive), bytes);
      later = await source.post("sync", {
        cursor: before.cursor,
        last: before.last,
        events: [extra()],
      });
    } finally {
      await source.close();
    }
    const restore = ["restore", archive, "-o", output];
    cli(restore, false, { AUDIT_BACKUP_KEY: key() });
    if (!pg) {
      cli(restore, false, { AUDIT_DATA_KEY: key() });
      cli(restore, false, { AUDIT_MODE: "evaluation" });
      writeFileSync(output + "-wal", "leftover");
      cli(restore, false);
      rmSync(output + "-wal");
      const corrupt = new DatabaseSync(input);
      corrupt.exec("UPDATE requests SET body='invalid'");
      corrupt.close();
      cli(["create", input, "-o", path("corrupt.oabackup")], false);
    }
    const bytes = readFileSync(archive);
    for (const pos of [4, 8, 30, bytes.length - 1, -1]) {
      const altered = Buffer.from(bytes);
      if (pos >= 0) altered[pos] ^= 1;
      writeFileSync(path("bad"), pos < 0 ? altered.subarray(0, -8) : altered);
      cli(["restore", path("bad"), "-o", output], false);
      assert.ok(!existsSync(output));
    }
    assert.equal(cli(["verify", archive]).format, pg ? "postgres" : "sqlite");
    cli(restore);
    cli(restore, false);
    assert.ok(!readdirSync(folder).some((n) => n.startsWith(".oa-recovery-")));
    if (pg) {
      assert.deepEqual(readFileSync(output), readFileSync(input));
      docker("createdb", "-U", "postgres", "-T", "template0", "restored");
      execFileSync(
        "docker",
        [
          "exec",
          "-i",
          container!,
          "pg_restore",
          "-U",
          "postgres",
          "--single-transaction",
          "-d",
          "restored",
        ],
        { input: readFileSync(output) },
      );
    }
    const recovered = await server(pg ? sql("restored") : output, true);
    try {
      assert.deepEqual(await recovered.post("sync", initial), before);
      await recovered.post("sync", initial, 2, 403);
      await recovered.post("sync", initial, 1, 403);
      assert.deepEqual(
        (await recovered.post("firm", { ...firmBody, pending: [] })).entries,
        [journal],
      );
      assert.equal(
        (
          await recovered.post("requests", {
            action: "download",
            id: request.id,
          })
        ).data,
        pdf,
      );
      assert.deepEqual(
        (await recovered.post("transfer", { action: "status", ...transfer }))
          .parts,
        [0],
      );
      const pending = {
        cursor: later.cursor,
        last: later.last,
        events: [extra()],
      };
      assert.equal(
        (await recovered.post("sync", pending, 0, 409)).historyMismatch,
        true,
      );
      const newBranch = await recovered.post("sync", {
        cursor: before.cursor,
        last: before.last,
        events: [extra()],
      });
      assert.equal(newBranch.cursor, later.cursor);
      assert.notEqual(newBranch.last, later.last);
      assert.equal(
        (await recovered.post("sync", pending, 0, 409)).historyMismatch,
        true,
      );
      await recovered.post(
        "transfer",
        {
          ...transfer,
          action: "write",
          part: 0,
          data: "AAAA",
          cursor: later.cursor,
          last: later.last,
        },
        0,
        409,
      );
      assert.equal((await recovered.post("sync", initial)).events.length, 3);
    } finally {
      await recovered.close();
    }
  },
);
