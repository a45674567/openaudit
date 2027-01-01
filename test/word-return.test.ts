import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import JSZip from "jszip";
import { fixture } from "./quality-fixture.ts";
import { readyPort } from "./server-start.ts";
import {
  accountBasis,
  newPreparation,
  savePreparation,
  draftAccounts,
} from "../src/accounts-pack.ts";
import { accountsWord } from "../src/accounts-export.ts";
import { checkWordReturn } from "../src/word-return.ts";
import {
  returned,
  returnedKey,
  retest,
  type ReturnRecord,
} from "../src/returned.ts";
import { event, uuid, type Event } from "../src/core.ts";
import { paper } from "../src/pilot.ts";
import { sourcesKey } from "../src/verification.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { readiness } from "../src/audit.ts";
import { restore, snapshot } from "../src/archive.ts";

async function example() {
  const { eng, log, report, review } = await fixture();
  const events = [...log, report, review(report)];
  const basis = accountBasis(events);
  const prep = newPreparation(basis, "Charity", "Alex");
  prep.policies = ["Basis", "Reserves", "Other"];
  prep.notes[0].policy = 2;
  prep.notes[0].text = "Contributed capital\nJuly sale & cash";
  const d = draftAccounts(events, prep);
  const baseline = new File([savePreparation(basis, prep)], "Preparation.json");
  const original = await accountsWord(d);
  async function file(
    edit = (xml: string) => xml,
    configure?: (zip: JSZip) => void,
  ) {
    const zip = await JSZip.loadAsync(original);
    const path = "word/document.xml";
    zip.file(path, edit(await zip.file(path)!.async("string")));
    configure?.(zip);
    return new File(
      [await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" })],
      "Return.docx",
    );
  }
  async function check(
    edit?: (xml: string) => string,
    configure?: (zip: JSZip) => void,
  ) {
    return (
      await checkWordReturn(
        events,
        baseline,
        await file(edit, configure),
        "Alex",
      )
    ).record;
  }
  function revision(record: ReturnRecord, prior?: Event) {
    const v = event(
      eng,
      paper("Word draft", "Check both periods"),
      prior?.target,
      prior ? [prior.id] : [],
      "Alex",
    );
    v.extensions = { [sourcesKey]: d.source, [returnedKey]: record };
    return v;
  }
  return { events, eng, d, check, revision, baseline, original, review };
}

test("read stored and compressed Word drafts and identify individual paragraph and cell changes", async () => {
  const { events, check, original, baseline } = await example();
  const a = await checkWordReturn(
    events,
    baseline,
    new File([original], "Draft accounts.docx"),
    "Alex",
  );
  assert.deepEqual(a.record.findings, []);
  assert.equal(a.record.word?.length, 64);
  assert.equal(a.record.workbook, undefined);
  const split = await check((xml) =>
    xml.replace("July sale", "July </w:t></w:r><w:r><w:t>sale"),
  );
  assert.deepEqual(split.findings, []);
  const r = await check((xml) =>
    xml
      .replace("July sale", "August sale")
      .replace(">1.00<", ">1.01<")
      .replace("Policy 2 ·", "Policy 1 ·"),
  );
  assert.equal(r.findings.length, 3);
  const note = r.findings.find((f) => f.observed.includes("August"))!;
  assert.match(note.cell, /^Word!P\d+$/);
  assert.match(note.label, /Note 1.*Equity/);
  assert.equal(note.expected, "Contributed capital\nJuly sale & cash");
  const cell = r.findings.find((f) => f.observed === "1.01")!;
  assert.match(cell.cell, /^Word!T\d+R\d+C3$/);
  assert.match(cell.label, /Current/);
  assert.equal(cell.expected, "1.00");
});

test("stop on incompatible Word sources, structural edits, active content and damaged packages", async () => {
  const { events, d, original, baseline, check } = await example();
  for (const [before, after] of [
    [d.report, uuid()],
    ["Charity ·", "Company ·"],
    ["</w:body>", "<w:p/></w:body>"],
    ["<w:tr>", "<w:tr><w:tc><w:p/></w:tc>"],
    ["<w:r>", "<w:r><w:fldChar/>"],
    ["<w:r>", "<w:r><w:vanish/>"],
    ["<w:r>", "<w:r><w:ins/>"],
    ["<w:document ", "<!DOCTYPE x><w:document "],
  ]) {
    await assert.rejects(
      check((xml) => {
        assert.ok(xml.includes(before));
        return xml.replace(before, after);
      }),
      /Word|reporting/,
    );
  }
  await assert.rejects(
    check(undefined, (z) => z.file("word/vbaProject.bin", "unsupported")),
    /Word/,
  );
  await assert.rejects(
    check(undefined, (z) =>
      z.file(
        "word/_rels/document.xml.rels",
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r" TargetMode="External" Target="https://example.invalid/" Type="hyperlink"/></Relationships>',
      ),
    ),
    /Word/,
  );
  const corrupt = original.slice();
  // A stored entry changed without a new CRC.
  const start = Buffer.from(corrupt).indexOf("July sale");
  assert.ok(start > 0);
  corrupt[start] = 65;
  const broken = original.slice();
  broken[broken.length - 1] = 255;
  for (const [data, name] of [
    [broken, "corrupt.docx"],
    [corrupt, "content.docx"],
    [original, "unrelated.docm"],
    [new Uint8Array(12000001), "huge.docx"],
  ] as const)
    await assert.rejects(
      checkWordReturn(events, baseline, new File([data], name), "Alex"),
      /Word|DOCX/,
    );
});

test("Word exceptions, retests, attribution and prior source revisions survive portable round trips", async () => {
  const { events, check, revision } = await example();
  const open = await check((xml) => xml.replace("July", "June"));
  const v = revision(open);
  assert.ok(readiness([...events, v]).invalid.has(v.target));
  const explained = structuredClone(open);
  explained.findings[0].explanation = "Reviewed the date";
  const a = revision(explained);
  assert.equal(retest(open, a).findings[0].explanation, "Reviewed the date");
  assert.equal(
    retest(await check((xml) => xml.replace("July", "May")), a).findings[0]
      .explanation,
    "",
  );
  const r = retest(await check(), a);
  assert.equal(r.cleared.length, 1);
  const b = revision(r, a);
  const all = [...events, a, b];
  validateWorkbenchLinks(all);
  const archive = await snapshot(all, true);
  const restored = await restore(new File([archive], "Word.audit"));
  assert.equal(restored.at(-1)?.extensions?.[returnedKey]?.word, r.word);
  const excel = { ...r, word: undefined, workbook: r.word, cleared: [] };
  assert.throws(() => retest(excel, a), /format/);
  for (const changed of [
    { ...r, workbook: r.word },
    { ...r, word: undefined },
    { ...r, word: undefined, workbook: r.word },
  ])
    assert.equal(returned.safeParse(changed).success, false);
  for (const invalid of [
    { ...b, extensions: undefined },
    { ...b, by: "Other" },
    revision({ ...r, cleared: [] }, a),
    revision({ ...r, previous: null, cleared: [] }, a),
  ]) {
    assert.throws(() => validateWorkbenchLinks([...events, a, invalid]));
  }
});

test("word retests refuse a change of baseline as evidence of correction", async () => {
  const { check, revision } = await example();
  const open = await check((xml) => xml.replace("July", "June"));
  const old = revision(open);
  const newer = retest(
    { ...(await check()), preparation: "0".repeat(64) },
    old,
  );
  assert.equal(newer.restart, true);
  assert.equal(newer.cleared.length, 0);
});

test(
  "firm sync rejects old clients, detached Word workpapers and reviews by the original checker",
  { timeout: 45000 },
  async () => {
    const { events, eng, review, check, revision } = await example();
    const draft = revision(await check());
    const submit = event(
      eng,
      {
        ...paper("Word draft", "Compare"),
        risk: "Changed note",
        owner: "Pat",
        assertion: "Presentation",
        result: "Matched",
        conclusion: "Agreed",
        ready: true,
      },
      draft.target,
      [draft.id],
      "Pat",
    );
    submit.extensions = draft.extensions;
    const approval = review(submit);
    const users = ["Alex", "Manager", "Pat"].map((name, i) => ({
      name,
      token: uuid(),
      role: i === 1 ? "reviewer" : "manager",
      engagements: [eng],
    }));
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        AUDIT_DB: ":memory:",
        AUDIT_USERS: JSON.stringify(users),
      },
    });
    try {
      const port = await readyPort(proc);
      async function send(
        e?: Event,
        i = e?.payload.kind === "review" ? 1 : 0,
        wordReturns = true,
      ) {
        const res = await fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + users[i].token },
          body: JSON.stringify({
            eng,
            cursor: 0,
            events: e ? [e] : [],
            wordReturns,
          }),
        });
        await res.text();
        return res.status;
      }
      for (const e of events) assert.equal(await send(e), 200);
      assert.equal(await send(draft, 0, false), 426);
      assert.equal(await send(draft, 2), 403);
      assert.equal(await send(draft), 200);
      assert.equal(await send(undefined, 0, false), 426);
      assert.equal(await send({ ...submit, extensions: undefined }, 2), 400);
      assert.equal(await send(submit, 2), 200);
      assert.equal(await send({ ...approval, by: "Alex" }, 0), 403);
      assert.equal(await send(approval), 200);
    } finally {
      proc.kill();
    }
  },
);
