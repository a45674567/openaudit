import type { Event } from "./core.ts";
import {
  disclosure,
  disclosureKey,
  type Disclosure,
  type Framework,
} from "./disclosures.ts";
import {
  returnedKey,
  returnRecord,
  type ReturnRecord,
  type Difference,
} from "./returned.ts";
import { reviewIssue } from "./standards.ts";
import { identity } from "./quality.ts";

export function assessed(e: Event) {
  const d = e.extensions?.[disclosureKey];
  if (!d || typeof d !== "object" || !("assessment" in d)) return false;
  const a = d.assessment;
  return !!a && typeof a === "object" && "evidence" in a;
}

export function disclosureAuthor(e: Event, name: string) {
  if (!assessed(e)) return false;
  const d = disclosure.parse(e.extensions![disclosureKey]);
  const a = d.assessment!.evidence!;
  return [d.preparer, a.accountsBy].some(
    (by) => identity(name) === identity(by),
  );
}

function independent(approval: Event, entry: Event, r: ReturnRecord) {
  return (
    !reviewIssue(approval, entry) &&
    identity(approval.by) !== identity(r.checkedBy)
  );
}

export type Impact = {
  entry: Event;
  record: ReturnRecord;
  approval?: Event;
  blocked: string;
};

// Recompute from the local heads, including a clean retest. The revision, not
// arrival time, identifies the evidence considered by the disclosure author.
export function currentReturns(
  heads: Map<string, Event[]>,
  byId: Map<string, Event>,
  report: string,
  template: Framework,
) {
  const result: Impact[] = [];
  for (const group of heads.values())
    for (const entry of group) {
      if (entry.extensions?.[returnedKey] === undefined) continue;
      const record = returnRecord(entry);
      if (!record || record.report !== report || record.template !== template)
        continue;
      const blocked =
        group.length > 1
          ? "Resolve competing return revisions."
          : record.findings.some((f) => !f.explanation)
            ? "Explain the open differences."
            : entry.payload.kind !== "paper" || !entry.payload.ready
              ? "Submit the returned accounts check."
              : "Obtain independent review of the returned accounts check.";
      result.push({ entry, record, blocked });
    }
  if (!result.length) return result;
  const indexed = new Map(result.map((x) => [x.entry.id, x]));
  for (const e of byId.values()) {
    if (e.payload.kind !== "review") continue;
    const item = indexed.get(e.payload.revision);
    if (
      !item ||
      heads.get(item.entry.target)?.length !== 1 ||
      item.record.findings.some((f) => !f.explanation) ||
      !independent(e, item.entry, item.record)
    )
      continue;
    if (!item.approval || item.approval.id > e.id) item.approval = e;
    item.blocked = "";
  }
  return result.sort((a, b) => a.entry.id.localeCompare(b.entry.id));
}

// A second independent approval of the same revision does not revoke a
// previously linked approval. Historic records are checked separately below.
export function needsReassessment(
  d: Disclosure,
  impacts: Impact[],
  byId: Map<string, Event>,
) {
  const links = d.assessment?.evidence?.returns ?? [];
  if (links.length !== impacts.length) return true;
  const indexed = new Map(links.map((l) => [l.revision, l]));
  return impacts.some(({ entry, record, blocked }) => {
    const link = indexed.get(entry.id);
    const approval = link && byId.get(link.review);
    return !!blocked || !approval || !independent(approval, entry, record);
  });
}

export function validateAssessment(e: Event, byId: Map<string, Event>) {
  const parents = e.parents
    .map((id) => byId.get(id))
    .filter((p): p is Event => !!p && assessed(p));
  if (!assessed(e)) {
    if (parents.length) throw Error("Keep the disclosure evidence attached.");
    return;
  }
  const raw = e.extensions![disclosureKey];
  const d = disclosure.parse(raw);
  const evidence = d.assessment!.evidence!;
  const inherited = parents.some(
    (parent) =>
      parent.target === e.target &&
      parent.eng === e.eng &&
      JSON.stringify(disclosure.parse(parent.extensions![disclosureKey])) ===
        JSON.stringify(d),
  );
  if (
    e.payload.kind !== "paper" ||
    e.extensions?.[returnedKey] !== undefined ||
    (!inherited && identity(e.by) !== identity(d.preparer))
  )
    throw Error("Check disclosure author and workpaper.");
  for (const p of parents)
    if (disclosure.parse(p.extensions![disclosureKey]).template !== d.template)
      throw Error("Keep the disclosure template.");
  const targets = new Set<string>();
  for (const link of evidence.returns) {
    const source = byId.get(link.revision),
      approval = byId.get(link.review),
      r = returnRecord(source);
    if (
      !source ||
      !approval ||
      !r ||
      source.eng !== e.eng ||
      source.payload.kind !== "paper" ||
      source.target === e.target ||
      targets.has(source.target) ||
      r.report !== d.report ||
      r.template !== d.template ||
      r.findings.some((f) => !f.explanation) ||
      !independent(approval, source, r)
    )
      throw Error(
        "Check the exact returned draft, report and independent review for this disclosure.",
      );
    targets.add(source.target);
  }
}

// These are navigation hints only. Use the original row order or the label
// from the trusted Word comparison, never the text supplied by the return.
export function affectedNotes(
  f: Difference,
  notes: { policy: number | null }[],
) {
  const note = /^Notes![A-Z](\d+)$/.exec(f.cell);
  if (note && +note[1] > 1) return [+note[1] - 1];
  const policy = /^Policies![A-Z](\d+)$/.exec(f.cell);
  const word =
    f.cell.startsWith("Word!") && /^(Note|Policy) (\d+) · /.exec(f.label);
  if (word && word[1] === "Note") return [+word[2]];
  const n = policy ? +policy[1] - 1 : word ? +word[2] : 0;
  return n > 0 ? notes.flatMap((v, i) => (v.policy === n ? [i + 1] : [])) : [];
}
