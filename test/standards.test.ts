import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { event, uuid, type Event } from "../src/core.ts";
import { standards, reviewIssue } from "../src/standards.ts";
import { snapshot } from "../src/archive.ts";
import { makeFiling } from "../src/filing.ts";
import { initialGovernance, governanceTarget } from "../src/governance.ts";
import { plan } from "./quality-fixture.ts";
import { filingFixture, assembly } from "./filing-fixture.ts";

const result = (events: Event[], code: string) =>
  standards(events).checks.find((c) => c.code === code);
test("ASA 230.9 flags ambiguous identities, missing extent and timestamp order", async () => {
  const { f, locked } = await filingFixture();
  const review = locked.find(
    (e) => e.payload.kind === "review" && e.payload.revision === f.paper.id,
  )!;
  assert.equal(review.payload.kind, "review");
  assert.equal(reviewIssue(review, f.paper), "");
  for (const invalid of [
    { ...review, by: " ＡLEX " },
    { ...review, at: "2020-01-01T00:00:00Z" },
    { ...review, payload: { ...review.payload, text: "  " } },
  ]) {
    const changed = locked.map((e) => (e.id === review.id ? invalid : e));
    assert.deepEqual(result(changed, "reviews")?.revisions, [review.id]);
    assert.equal(result(changed, "workpapers")?.result, "Attention");
  }
  assert.equal(standards(locked).attention, 0);
  assert.equal(result(locked, "analytics")?.result, "Manual");
});

test("ASQM 1.34(f) follows the current listed classification including competing revisions", async () => {
  const { f } = await filingFixture();
  const skipped = event(
    f.eng,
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
    f.target,
    [],
    "Pat",
  );
  const initial = [...f.work, skipped];
  assert.equal(result(initial, "applicability")?.result, "Manual");
  const gov = (listed: boolean, parents: string[] = []) =>
    event(
      f.eng,
      { ...initialGovernance(), listed },
      governanceTarget(f.eng),
      parents,
      "Alex",
    );
  const yes = gov(true),
    no = gov(false);
  assert.equal(
    result([...initial, yes, no], "applicability")?.result,
    "Attention",
  );
  assert.equal(
    result([...initial, yes, gov(false, [yes.id])], "applicability")?.result,
    "Manual",
  );
  assert.equal(
    result([...f.work, f.start, yes], "applicability")?.result,
    "Recorded",
  );
});

test("ASA 220 and ASQM 2 distinguish pending review, clearance, completion and subsequent changes", async () => {
  const { f, work, base } = await filingFixture();
  assert.equal(
    result([...f.work, f.start], "independent-review")?.result,
    "Attention",
  );
  assert.equal(result(work, "independent-review")?.result, "Recorded");
  assert.equal(result(work, "clearance")?.result, "Recorded");
  assert.equal(result(work, "completion")?.result, "Attention");
  assert.equal(result(base, "completion")?.result, "Recorded");
  const revised = event(
    f.eng,
    f.paper.payload,
    f.paper.target,
    [f.paper.id],
    "Alex",
  );
  for (const code of [
    "workpapers",
    "clearance",
    "independent-review",
    "completion",
  ])
    assert.equal(result([...base, revised], code)?.result, "Attention");
});

test("ASA 230.13–16 reports delays and unresolved addenda separately from file integrity", async () => {
  const { open, locked, f } = await filingFixture();
  assert.equal(result(locked, "assembly")?.result, "Recorded");
  const late = await makeFiling(open, "Pat", "2026-12-10", {
    ...assembly,
    late: "Escalated delay",
  });
  assert.match(result([...open, late], "assembly")!.detail, /delay/);
  const note = await makeFiling(locked, "Alex", "2026-12-01", {
    stage: "Addendum",
    source: f.paper.id,
    type: "Administrative clarification",
    reason: "Cross reference",
    change: "Link",
    exceptional: null,
    respondsTo: null,
  });
  assert.equal(result([...locked, note], "assembly")?.result, "Attention");
});

test("standards CLI gives independent integrity and documentation outcomes, preserving original files", async () => {
  const { work, locked } = await filingFixture();
  const dir = await mkdtemp(join(tmpdir(), "openaudit-validate-"));
  try {
    const open = join(dir, "pending.audit"),
      closed = join(dir, "closed.audit");
    await writeFile(open, await snapshot(work));
    await writeFile(closed, await snapshot(locked));
    const run = (...args: string[]) =>
      spawnSync(process.execPath, ["validate.mjs", ...args], {
        encoding: "utf8",
      });
    assert.equal(run(open).status, 0);
    assert.equal(run("--standards", closed).status, 0);
    const check = run("--json", "--standards", open, closed);
    assert.equal(check.status, 1);
    const [a, b] = check.stdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.equal(a.integrity, true);
    assert.equal(a.standards.attention, 1);
    assert.equal(b.standards.attention, 0);
    assert.ok(b.standards.manual > 0);
    assert.ok(!check.stdout.includes("Dispatch testing"));
    assert.equal(run("--unsupported").status, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
