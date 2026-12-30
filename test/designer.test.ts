import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./quality-fixture.ts";
import { event, current, uuid, type Event } from "../src/core.ts";
import { financialSources } from "../src/financial.ts";
import { readiness } from "../src/audit.ts";
import { designKey, type Design } from "../src/methods.ts";
import { snapshot, restore } from "../src/archive.ts";
import { sourcesKey } from "../src/verification.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import {
  designDraft,
  designInfo,
  templateFile,
  parseTemplate,
  controlKey,
} from "../src/designer.ts";

const input: Design = {
  title: "Cash analysis",
  version: 1,
  body: "{caption} {current} / {prior} / {movement}",
  local: "Check the bank letter.",
  condition: "Always",
  caption: "Cash",
};
async function designed() {
  const { log, eng, review, lead } = await fixture();
  const [s] = financialSources(log);
  const put = (draft: ReturnType<typeof designDraft>) => {
    const e = event(eng, draft.payload, draft.target, draft.parents, "Alex");
    e.extensions = draft.extensions;
    log.push(e);
    return e;
  };
  const v = put(designDraft(log, input, s.basis.join("/")));
  assert.throws(() => templateFile(log, v));
  const submitted = event(
    eng,
    {
      ...designDraft(log, input, s.basis.join("/")).payload,
      owner: "Lee",
      risk: "Cash",
      assertion: "Existence",
      result: "Letter agreed",
      conclusion: "Agreed",
      ready: true,
      procedure:
        (v.payload as { procedure: string }).procedure +
        "\nConfirm branch hours.",
    },
    v.target,
    [v.id],
    "Lee",
  );
  submitted.extensions = v.extensions;
  log.push(submitted, review(submitted));
  return { log, eng, review, lead, s, v, submitted, put };
}

test("update carries work, appended edits, folder and original review into history only", async () => {
  const { log, submitted, s, put } = await designed();
  const file = templateFile(log, submitted);
  assert.deepEqual(Object.keys(file).sort(), [
    "body",
    "condition",
    "edition",
    "format",
    "series",
  ]);
  assert.ok(!JSON.stringify(file).includes("branch"));
  const old = designInfo(log, submitted);
  assert.match(old.next.local, /bank letter.\nConfirm branch hours/);
  const update = parseTemplate(
    JSON.stringify({ ...file, edition: 2, body: "Recheck {movement}" }),
    submitted,
  );
  const draft = designDraft(
    log,
    old.next,
    s.basis.join("/"),
    submitted,
    "Use revised instructions",
    update,
  );
  assert.equal(draft.payload.owner, "Lee");
  assert.equal(draft.payload.ready, false);
  assert.match(
    draft.payload.procedure,
    /Recheck 0.00\nCheck the bank letter.\nConfirm branch hours/,
  );
  assert.equal(draft.payload.result, "Letter agreed");
  const revised = put(draft);
  assert.throws(
    () => designDraft(log, old.next, s.basis.join("/"), submitted, "Duplicate"),
    /current/,
  );
  validateWorkbenchLinks(log);
  for (const v2 of [false, true]) {
    const restored = await restore(
      new File([await snapshot(log, v2)], "design.audit"),
    );
    const { heads, approved } = current(restored);
    assert.ok(approved.has(submitted.id));
    assert.ok(!approved.has(revised.id));
    assert.equal(heads.get(revised.target)?.[0].id, revised.id);
    assert.equal(
      designInfo(restored, revised).source?.figures[0].current,
      "100",
    );
  }
});
test("template imports reject unrelated, stale, malformed and over-sized files", async () => {
  const { log, submitted } = await designed();
  const f = templateFile(log, submitted);
  for (const changes of [
    {},
    { edition: 0 },
    { series: uuid(), edition: 2 },
    { local: "discard", edition: 2 },
    { body: "{eval}", edition: 2 },
    { body: "x".repeat(4001), edition: 2 },
  ]) {
    assert.throws(() =>
      parseTemplate(JSON.stringify({ ...f, ...changes }), submitted),
    );
  }
  assert.throws(() => parseTemplate(" ".repeat(33000) + JSON.stringify(f)));
});
test("historical figures replay the original lead and source changes block implicit refresh", async () => {
  const { log, submitted, eng, lead, s } = await designed();
  const old = designInfo(log, submitted);
  log.push(event(eng, lead.payload, lead.target, [lead.id], "Lee"));
  assert.equal(financialSources(log).length, 0);
  assert.ok(readiness(log).invalid.has(submitted.target));
  assert.deepEqual(designInfo(log, submitted).source?.basis, s.basis);
  assert.throws(
    () => designDraft(log, old.next, s.basis.join("/"), submitted, "Refresh"),
    /reviewed/,
  );
  assert.throws(() => templateFile(log, submitted));
  validateWorkbenchLinks(log);
});
test("tampered generated values, edition metadata and removed source links fail replay", async () => {
  const { log, v, submitted } = await designed();
  for (const change of [
    (e: Event) => {
      if (e.payload.kind === "paper") e.payload.procedure = "999";
    },
    (e: Event) => {
      delete e.extensions![sourcesKey];
    },
    (e: Event) => {
      e.extensions![controlKey] = {};
    },
    (e: Event) => {
      e.extensions![designKey] = { ...input, version: 3 };
    },
  ]) {
    const bad = structuredClone(v);
    change(bad);
    assert.throws(() =>
      validateWorkbenchLinks(
        log.map((e) => (e === v ? bad : e)),
        [bad],
      ),
    );
  }
  const copy = structuredClone(submitted);
  copy.extensions![designKey] = { ...input, body: "Replaced" };
  assert.throws(() => validateWorkbenchLinks([...log, copy], [copy]));
});
test("inline procedure changes require reconciliation and conflicting heads cannot be revised", async () => {
  const { log, v, submitted, s, eng } = await designed();
  if (submitted.payload.kind !== "paper") throw Error();
  submitted.payload.procedure = "Manually checked the cash letter";
  const info = designInfo(log, submitted);
  assert.equal(info.manual, true);
  assert.throws(
    () => designDraft(log, info.next, s.basis.join("/"), submitted, "Refresh"),
    /reconcile/i,
  );
  assert.doesNotThrow(() =>
    designDraft(
      log,
      info.next,
      s.basis.join("/"),
      submitted,
      "Retained wording",
      undefined,
      true,
    ),
  );
  const concurrent = event(eng, v.payload, v.target, [v.id], "Other");
  log.push(concurrent);
  assert.throws(
    () =>
      designDraft(
        log,
        info.next,
        s.basis.join("/"),
        submitted,
        "Refresh",
        undefined,
        true,
      ),
    /current/,
  );
});

test("legacy unlinked designs keep their series, condition and folder without inheriting an approval", async () => {
  const { log, eng, review } = await fixture();
  const first = designDraft(
    log,
    { ...input, body: "Check dispatch.", caption: "" },
    "",
  );
  const legacy = event(
    eng,
    {
      ...first.payload,
      owner: "Sam",
      risk: "Cut-off",
      assertion: "Completeness",
      ready: true,
      result: "Tested",
      conclusion: "Agreed",
    },
    uuid(),
    [],
    "Sam",
  );
  legacy.extensions = {
    ...first.extensions,
    "org.openaudit.binder": "Permanent / Stock",
  };
  delete legacy.extensions[controlKey];
  log.push(legacy, review(legacy));
  const update = designDraft(
    log,
    { ...designInfo(log, legacy).next, body: "Inspect dispatch." },
    "",
    legacy,
    "Add inspection",
  );
  assert.equal(update.extensions["org.openaudit.binder"], "Permanent / Stock");
  const next = event(eng, update.payload, update.target, update.parents, "Lee");
  next.extensions = update.extensions;
  log.push(next);
  validateWorkbenchLinks(log);
  const info = designInfo(log, next);
  assert.equal(info.c?.series, legacy.target);
  assert.equal(info.c?.edition, 2);
  assert.ok(!current(log).approved.has(next.id));
  assert.equal(info.next.local, input.local);
});
test("a review made by the preparer cannot issue a reusable template", async () => {
  const { submitted, log, review } = await designed();
  log.pop();
  log.push(review(submitted, " lee "));
  assert.throws(() => templateFile(log, submitted), /reviewed/);
});
test("a template reused in another engagement starts unapproved with local values and no origin links", async () => {
  const { log, submitted } = await designed();
  const edition = templateFile(log, submitted);
  const next = await fixture();
  const [source] = financialSources(next.log);
  const draft = designDraft(
    next.log,
    { ...input, local: "Review local scope." },
    source.basis.join("/"),
    undefined,
    "",
    edition,
  );
  assert.equal(draft.target, undefined);
  assert.equal(draft.payload.ready, false);
  assert.deepEqual(draft.parents, []);
  assert.deepEqual(draft.extensions[sourcesKey], source.basis);
  assert.ok(!draft.payload.procedure.includes("bank letter"));
  assert.equal(draft.payload.owner, "");
  const e = event(next.eng, draft.payload, uuid(), [], "Alex");
  e.extensions = draft.extensions;
  validateWorkbenchLinks([...next.log, e]);
});
