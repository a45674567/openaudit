import assert from "node:assert/strict";
import test from "node:test";
import { event, uuid, type Event } from "../src/core.ts";
import { riskFixture } from "./risk-fixture.ts";
import { library, tailor, type Area } from "../src/methods.ts";
import {
  recommendations,
  planDraft,
  programmeKey,
  programmeInfo,
  departures,
  canUse,
} from "../src/programme.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { readiness } from "../src/audit.ts";
import { restore, snapshot } from "../src/archive.ts";
const profile = {
  area: "Revenue" as Area,
  significant: true,
  fraud: true,
  reliance: true,
  outsourced: true,
  exposure: true,
};
const rationale = "Revenue recognised at dispatch with variable consideration.";
function scenario() {
  const { eng, root, data, review } = riskFixture();
  const draft = planDraft(
    profile,
    { outsourced: "Scoped in separate service work." },
    rationale,
    "Alex",
  );
  const first = event(eng, draft.payload, uuid(), [], "Alex");
  first.extensions = draft.extensions;
  const submitted = event(
    eng,
    { ...draft.payload, ready: true, controls: "Inspect approval log." },
    first.target,
    [first.id],
    "Lee",
  );
  submitted.extensions = structuredClone(draft.extensions);
  const approved = review(submitted);
  const step = draft.payload.steps[0];
  const paper = event(
    eng,
    {
      ...data,
      risk: draft.payload.description,
      assessment: draft.payload.assessment,
      procedure: step.procedure,
      assertion: step.assertion,
      response: { risk: first.target, revision: submitted.id, step: step.id },
    },
    uuid(),
    [],
    "Alex",
  );
  return {
    root,
    first,
    submitted,
    approved,
    paper,
    review,
    log: [root, first, submitted, approved, paper],
  };
}
test("all 13 area questions activate specific procedures, with independent risk and service switches", () => {
  const areas = Object.keys(library) as Area[];
  assert.equal(areas.length, 13);
  for (const area of areas) {
    const base = {
      area,
      significant: false,
      exposure: false,
      fraud: false,
      outsourced: false,
      reliance: false,
    };
    const core = recommendations(base);
    assert.equal(core.length, library[area].length);
    for (const key of [
      "significant",
      "exposure",
      "fraud",
      "outsourced",
      "reliance",
    ]) {
      const next = recommendations({ ...base, [key]: true });
      assert.equal(next.length, core.length + 1);
      assert.equal(next.at(-1)!.key, key);
      assert.ok(next.at(-1)!.trigger);
    }
    const draft = planDraft({ ...profile, area }, {}, rationale, "Alex");
    assert.equal(draft.payload.steps.length, core.length + 5);
    assert.equal(draft.payload.ready, false);
    assert.equal(draft.payload.fraud, true);
  }
  for (const omit of [
    { fraud: " " },
    { unrelated: "No" },
    Object.fromEntries(recommendations(profile).map((r) => [r.key, "None"])),
  ])
    assert.throws(() => planDraft(profile, omit, rationale, "Alex"));
});
test("tailoring survives both archive formats and needs independent approval before use", async () => {
  const { log, submitted, review, paper } = scenario();
  const pending = log.slice(0, 3);
  assert.equal(canUse(readiness(pending).risks[0]), false);
  assert.ok(readiness([...pending, paper]).invalid.has(paper.target));
  assert.throws(
    () => validateWorkbenchLinks([...pending, paper], [paper]),
    /approval/,
  );
  for (const by of ["  aLeX ", "LEE", ""]) {
    const bad = review(submitted, by);
    assert.throws(
      () => validateWorkbenchLinks([...pending, bad], [bad]),
      /independent/,
    );
  }
  for (const v2 of [false, true]) {
    const saved = await restore(
      new File([await snapshot(log, v2)], "adaptive.audit"),
    );
    const item = readiness(saved).risks[0];
    assert.ok(canUse(item));
    assert.equal(programmeInfo(item.e)!.basis.reason, rationale);
    assert.equal(readiness(saved).invalid.has(paper.target), false);
  }
  const legacy = event(
    submitted.eng,
    tailor("Cash", [0], "Legacy", "Alex", false, false).payload,
    uuid(),
    [],
    "Alex",
  );
  legacy.extensions = { "org.openaudit.tailoring": { version: "AU-1" } };
  validateWorkbenchLinks([legacy]);
  assert.equal(programmeInfo(legacy), undefined);
});
test("replay rejects stripped provenance, changed decision sets and unsupported changes, including during restore", async () => {
  const { log, submitted, first, paper, review } = scenario();
  const original = programmeInfo(submitted)!;
  const revise = (ext: Event["extensions"]) => ({
    ...submitted,
    extensions: ext,
  });
  for (const bad of [
    revise(undefined),
    revise({
      [programmeKey]: {
        ...original,
        basis: { ...original.basis, reason: "Changed" },
      },
    }),
    { ...submitted, parents: [] },
    { ...submitted, parents: [submitted.id] },
  ]) {
    assert.throws(() => validateWorkbenchLinks([log[0], first, bad], [bad]));
  }
  const damaged = structuredClone(log);
  const root = programmeInfo(first)!;
  root.basis.choices.pop();
  damaged[1].extensions = { [programmeKey]: root };
  await assert.rejects(async () =>
    restore(new File([await snapshot(damaged, true)], "damaged.audit")),
  );
  if (submitted.payload.kind !== "risk") throw Error();
  const risk = structuredClone(submitted.payload);
  risk.steps[0].procedure = "Inspect acceptance dates instead";
  assert.equal(departures(risk, original.basis).length, 1);
  const changed = event(first.eng, risk, first.target, [submitted.id], "Lee");
  changed.extensions = first.extensions;
  assert.throws(() => validateWorkbenchLinks([...log, changed]), /explain/i);
  changed.extensions = {
    [programmeKey]: { ...original, change: "Delivery depends on acceptance." },
  };
  const updated = [...log, changed];
  validateWorkbenchLinks(updated);
  assert.equal(canUse(readiness(updated).risks[0]), false);
  assert.ok(readiness([...updated, review(changed)]).invalid.has(paper.target));
  const branch = event(first.eng, risk, first.target, [submitted.id], "Sam");
  branch.extensions = changed.extensions;
  assert.ok(
    readiness([...updated, review(changed), branch]).risks.every(
      (x) => !canUse(x),
    ),
  );
});

test("firm server rejects pre-approval links, identity substitution and missing decisions atomically", async () => {
  const { spawn } = await import("node:child_process");
  const { readyPort } = await import("./server-start.ts");
  const { log, root, first, submitted, paper, approved, review } = scenario();
  const eng = root.eng;
  const users = ["Alex", "Lee", "Manager"].map((name) => ({
    name,
    role: "manager",
    engagements: [eng],
    token: uuid(),
  }));
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      AUDIT_DB: ":memory:",
      AUDIT_POSTGRES: "",
      PORT: "0",
      HOST: "127.0.0.1",
      AUDIT_USERS: JSON.stringify(users),
    },
  });
  try {
    const port = await readyPort(child);
    const send = async (
      user: number,
      events: Event[],
      expected = 200,
      programmes = true,
    ) => {
      const response = await fetch("http://127.0.0.1:" + port + "/api/sync", {
        method: "POST",
        headers: { Authorization: "Bearer " + users[user].token },
        body: JSON.stringify({ eng, cursor: 0, events, programmes }),
      });
      assert.equal(response.status, expected);
      return response.json();
    };
    await send(0, [root, first], 426, false);
    await send(0, [root, first]);
    await send(1, [], 426, false);
    await send(1, [{ ...submitted, extensions: undefined }], 400);
    await send(0, [submitted], 403);
    await send(1, [submitted]);
    await send(0, [paper], 400);
    await send(0, [approved], 403);
    await send(0, [review(submitted, "Alex")], 400);
    await send(2, [approved]);
    await send(0, [paper]);
    const result = await send(1, []);
    assert.deepEqual(
      result.events.map((e: Event) => e.id),
      log.map((e) => e.id),
    );
    assert.equal(canUse(readiness(result.events).risks[0]), true);
  } finally {
    child.kill();
  }
});
