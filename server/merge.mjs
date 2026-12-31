import { event } from "../src/core.ts";
import { isDeepStrictEqual as same } from "node:util";

// Merge only drafts based on the same revision. Audit decisions and professional
// judgements always require the auditor to reconcile the versions explicitly.
export function combine(base, left, right) {
  const k = base.payload.kind;
  if (!["plan", "paper"].includes(k) || base.payload.ready) return;
  if (
    [left, right].some(
      (e) =>
        e.eng !== base.eng ||
        e.target !== base.target ||
        e.payload.kind !== k ||
        e.payload.ready ||
        e.parents.length !== 1 ||
        e.parents[0] !== base.id ||
        !same(e.extensions, base.extensions),
    )
  )
    return;
  if (base.extensions || [base,left,right].some(e=>e.payload.response)) return;
  const sensitive = new Set([
    "conclusion",
    "materiality",
    "result",
    "evidence",
    "adjustment",
    "corrected",
    "assessment",
  ]);
  const payload = { ...base.payload };
  for (const field of Object.keys(payload)) {
    const old = payload[field],
      a = left.payload[field],
      b = right.payload[field];
    if (same(old, a) && same(old, b)) continue;
    if (sensitive.has(field) || (!same(a, old) && !same(b, old) && !same(a, b)))
      return;
    payload[field] = same(old, a) ? b : a;
  }
  return event(
    base.eng,
    payload,
    base.target,
    [left.id, right.id],
    "Automatic draft merge",
  );
}

export function draftIndex(db, get, insert) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS drafts(eng TEXT, target TEXT,id TEXT PRIMARY KEY); CREATE INDEX IF NOT EXISTS draft_target ON drafts(eng,target)",
  );
  const record = db.prepare("INSERT INTO drafts VALUES(?,?,?)");
  const refs = db.prepare("SELECT id FROM drafts WHERE eng=? AND target=?");
  return async (eng, edits) => {
    const targets = new Set();
    for (const e of edits) {
      await record.run(eng, e.target, e.id);
      targets.add(e.target);
    }
    for (const target of targets) {
      const variants = [];
      for (const r of await refs.all(eng, target))
        variants.push(JSON.parse((await get(r.id, eng)).event));
      const retired = new Set(variants.flatMap((e) => e.parents));
      const heads = variants.filter((e) => !retired.has(e.id));
      if (heads.length !== 2 || heads[0].parents.length !== 1) continue;
      const base = await get(heads[0].parents[0], eng);
      if (!base) continue;
      const merged = combine(JSON.parse(base.event), ...heads);
      if (merged) {
        await insert(merged);
        await record.run(eng, target, merged.id);
      }
    }
  };
}
