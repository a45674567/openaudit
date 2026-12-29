import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readyPort } from "./server-start.ts";

test("a failed fixture reports early exit without printing its output", async () => {
  const child = spawn(process.execPath, [
    "-e",
    "console.error('synthetic'); process.exit(7)",
  ]);
  await assert.rejects(readyPort(child), {
    message: "Test server exited before readiness (7)",
  });
});

test("parallel listeners get distinct kernel-assigned loopback ports", async () => {
  const start = () =>
    spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        AUDIT_MODE: "evaluation",
        AUDIT_DB: ":memory:",
        AUDIT_POSTGRES: "",
        AUDIT_USERS: "[]",
      },
    });
  const a = start(),
    b = start();
  try {
    const ports = await Promise.all([readyPort(a), readyPort(b)]);
    assert.notEqual(...ports);
    for (const port of ports) assert.ok(port > 0 && port <= 65535);
  } finally {
    a.kill();
    b.kill();
  }
});
