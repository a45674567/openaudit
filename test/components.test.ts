import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configuration } from "../configuration.mjs";
import { event, uuid } from "../src/core.ts";
import { paper } from "../src/pilot.ts";
import { fixture } from "./quality-fixture.ts";
import { readyPort } from "./server-start.ts";

function setup() {
  const group = uuid(),
    work = uuid(),
    other = uuid();
  const links = [
    { group, workspace: work, code: "NORTH", name: "North", period: "2026" },
    { group, workspace: other, code: "SOUTH", name: "South", period: "2026" },
  ];
  const accounts = [
    {
      name: "Group",
      token: uuid(),
      role: "manager",
      engagements: [group],
      componentWorkspaces: [work, other],
    },
    {
      name: "Alex",
      token: uuid(),
      role: "preparer",
      engagements: [],
      componentWorkspaces: [work],
    },
    {
      name: "Manager",
      token: uuid(),
      role: "reviewer",
      engagements: [],
      componentWorkspaces: [work],
    },
    {
      name: "South",
      token: uuid(),
      role: "preparer",
      engagements: [],
      componentWorkspaces: [other],
    },
    { name: "Parent", token: uuid(), role: "manager", engagements: [group] },
  ];
  return {
    group,
    work,
    other,
    links,
    accounts,
    env: () => ({
      AUDIT_COMPONENTS: JSON.stringify(links),
      AUDIT_USERS: JSON.stringify(accounts),
    }),
  };
}
test("component assignments are explicit, non-overlapping and fail closed", () => {
  const a = setup();
  assert.deepEqual(configuration(a.env()).users[1].engagements, [a.work]);
  for (const mutate of [
    (s) => (s.links[0].workspace = s.other),
    (s) => (s.links[0].group = s.other),
    (s) => (s.links[1].code = "NORTH"),
    (s) => (s.links[0].code = "bad"),
    (s) => (s.accounts[1].role = "client"),
    (s) => s.accounts[1].engagements.push(s.group),
    (s) => s.accounts[4].engagements.push(s.work),
    (s) => s.accounts[1].componentWorkspaces!.push(uuid()),
    (s) => (s.accounts[0].engagements = []),
    (s) => s.accounts[1].componentWorkspaces!.push(s.work),
  ] as ((s: ReturnType<typeof setup>) => unknown)[]) {
    const state = setup();
    mutate(state);
    assert.throws(() => configuration(state.env()));
  }
});
test("isolated component workspaces deny siblings and parent access and release only reviewed current balances", async () => {
  const { group, work, other, links, accounts, env } = setup();
  const tmp = mkdtempSync(join(tmpdir(), "oa-components-"));
  let processServer: ReturnType<typeof spawn> | undefined;
  async function start() {
    const child = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        ...env(),
        PORT: "0",
        HOST: "127.0.0.1",
        AUDIT_DB: join(tmp, "test.sqlite"),
      },
    });
    processServer = child;
    const base = "http://127.0.0.1:" + (await readyPort(child));
    return async (user: number, path: string, body: object, expected = 200) => {
      const res = await fetch(base + "/api/" + path, {
        method: "POST",
        headers: { Authorization: "Bearer " + accounts[user].token },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      assert.equal(
        res.status,
        expected,
        path + " " + JSON.stringify(data).slice(0, 300),
      );
      return data;
    };
  }
  async function stop() {
    if (processServer && processServer.exitCode === null) {
      const end = once(processServer, "exit");
      processServer.kill();
      await end;
    }
  }
  try {
    let api = await start();
    const create = {
      action: "create",
      eng: work,
      group,
      code: "NORTH",
      instructions: "Inspect local revenue",
    };
    const trial = { action: "trial", eng: work, group, code: "NORTH" };
    const pull = { eng: work, cursor: 0, events: [] };
    const profile = await api(1, "profile", {});
    assert.deepEqual(profile.engagements, [work]);
    assert.ok(
      !JSON.stringify(profile).includes(group) &&
        !JSON.stringify(profile).includes(other),
    );
    await api(1, "sync", pull, 403);
    await api(1, "component", create, 403);
    await api(4, "component", create, 403);
    await api(0, "component", create, 201);
    await api(0, "component", create, 409);
    await api(
      0,
      "component",
      { ...create, eng: other, code: "SOUTH", instructions: "SOUTH ONLY" },
      201,
    );
    const initial = await api(1, "sync", pull);
    assert.equal(initial.grant.component, "NORTH");
    assert.equal(initial.events.length, 2);
    assert.match(JSON.stringify(initial), /Inspect local revenue/);
    assert.ok(!JSON.stringify(initial).includes(group));
    for (const eng of [group, other])
      for (const path of [
        "sync",
        "transfer",
        "reservations",
        "requests",
        "component",
        "rollover",
      ])
        await api(1, path, { ...pull, eng }, 403);
    await api(0, "rollover", { eng: group, destination: work }, 403);
    await api(1, "component", trial, 403);
    await api(0, "component", { ...trial, code: "SOUTH" }, 403);
    await api(0, "component", trial, 409);
    const draft = event(
      work,
      paper("Internal", "Private details"),
      uuid(),
      [],
      "Alex",
    );
    await api(2, "sync", { ...pull, events: [draft] }, 403);
    await api(1, "sync", { ...pull, events: [{ ...draft, by: "Group" }] }, 403);
    await api(1, "sync", { ...pull, events: [{ ...draft, eng: other }] }, 400);
    await api(
      1,
      "sync",
      {
        ...pull,
        events: [{ ...draft, extensions: initial.events[0].extensions }],
      },
      403,
    );
    await api(1, "requests", { eng: work, action: "list" }, 403);
    await api(1, "sync", { ...pull, events: [draft] });
    const { log, review } = await fixture();
    const ledger = log.find((e) => e.payload.kind === "ledger")!,
      balance = log.find((e) => e.payload.kind === "balance")!;
    ledger.eng = balance.eng = work;
    await api(1, "sync", { ...pull, events: [ledger] });
    await api(1, "sync", { ...pull, events: [balance] });
    await api(0, "component", trial, 409);
    const sign = { ...review(balance), eng: work };
    await api(2, "sync", { ...pull, events: [sign] });
    const result = await api(0, "component", trial);
    assert.equal(result.revision, balance.id);
    assert.equal(result.review, sign.id);
    assert.equal(result.trial[1].closing, "-100");
    assert.doesNotMatch(
      JSON.stringify(result),
      /Private details|ledger.csv|Inspect local revenue/,
    );
    const changed = { ...balance, id: uuid(), parents: [balance.id] };
    await api(1, "sync", { ...pull, events: [changed] });
    await api(0, "component", trial, 409);
    const disputed = {
      ...balance,
      id: uuid(),
      parents: [changed.id],
      payload: {
        ...balance.payload,
        investigation: "Outstanding",
        trial: [
          { account: "A", opening: "0", closing: "99" },
          { account: "B", opening: "0", closing: "-99" },
        ],
      },
    };
    await api(1, "sync", { ...pull, events: [disputed] });
    await api(2, "sync", {
      ...pull,
      events: [{ ...review(disputed), eng: work }],
    });
    await api(0, "component", trial, 409);
    if (!process.env.AUDIT_POSTGRES) {
      await stop();
      links[0].code = "WEST";
      api = await start();
      await api(1, "sync", pull, 403);
      await api(0, "component", { ...create, code: "WEST" }, 409);
      await stop();
      links.length = 0;
      for (const account of accounts) delete account.componentWorkspaces;
      accounts[1].engagements = [work];
      api = await start();
      await api(1, "sync", pull, 403);
    }
  } finally {
    await stop();
    rmSync(tmp, { recursive: true, force: true });
  }
});
