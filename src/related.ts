import { z } from "zod";
import type { Event } from "./core.ts";
import { identity } from "./quality.ts";
import { toCents } from "./balance.ts";

export const procedures = {
  enquiry:
    "Management enquiries, changes from last year and purpose of dealings",
  controls: "Identification, authorisation and disclosure controls",
  inspection:
    "Bank and legal confirmations, minutes and other records inspected",
  fraud: "Team discussion, dominant influence, fraud risks and responses",
  scope:
    "Population completeness, unusual transactions and work beyond the listing",
  disclosure: "Accounting, disclosures and fair presentation",
  representations:
    "Written representations obtained or exceptions and implications",
  governance:
    "Significant matters communicated to governance or reasons inapplicable",
  conclusion: "Overall conclusion and implications for reporting",
};
export const relationships = [
  "Controls",
  "Controlled by",
  "Common control",
  "Significant influence",
  "Key management",
  "Close family",
  "Associate or joint venture",
  "Other",
] as const;
export const origins = ["Management", "Previously undisclosed"] as const;
export const results = [
  "Pending",
  "Unrelated",
  "Ordinary",
  "Outside normal course",
  "Significant outside normal course",
] as const;
const text = z.string().trim().max(5000);
const name = z.string().trim().max(200);
const id = z.uuid();
const party = z.object({
  id,
  name: name.min(1, "Name each related party."),
  aliases: z.array(name.min(1)).max(30),
  via: id.nullable(),
  nature: z.enum(relationships),
  basis: text,
  origin: z.enum(origins),
  response: text,
});
const test = z.object({
  id,
  party: id,
  row: id.nullable(),
  reference: text,
  date: z.iso.date().nullable(),
  amount: z.string().trim().max(40),
  result: z.enum(results),
  finding: text,
  paper: id.nullable(),
  risk: id.nullable(),
  terms: text,
  approval: text,
  arm: z.boolean(),
  support: text,
  omitted: z.boolean(),
  response: text,
});
const schema = z.object({
  kind: z.literal("related"),
  ready: z.boolean(),
  parties: z.array(party).max(250),
  tests: z.array(test).max(5000),
  population: z.array(id).max(100000),
  paper: id.nullable(),
  resolution: text,
  enquiry: text,
  controls: text,
  inspection: text,
  fraud: text,
  scope: text,
  disclosure: text,
  representations: text,
  governance: text,
  conclusion: text,
});
export type Related = z.infer<typeof schema>;
export type Party = Related["parties"][number];
export type Test = Related["tests"][number];
export function relatedTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 3).toString(16) + eng.slice(1);
}
export const normal = (s: string) =>
  identity(s)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function listingEvents(events: Event[]) {
  return events.filter(
    (v): v is Event & { payload: Extract<Event["payload"], { kind: "row" }> } =>
      v.payload.kind === "row",
  );
}
export type Listing = ReturnType<typeof listingEvents>[number];
export function candidates(parties: Party[], rows: Listing[]) {
  const names = new Map<string, Set<string>>();
  for (const p of parties)
    for (const value of [p.name, ...p.aliases]) {
      const key = normal(value);
      if (!key) continue;
      if (!names.has(key)) names.set(key, new Set());
      names.get(key)!.add(p.id);
    }
  const matches: { row: string; party: string }[] = [];
  for (const e of rows) {
    const set = names.get(normal(e.payload.value.supplier));
    if (set)
      for (const party of set) {
        matches.push({ row: e.id, party });
        if (matches.length > 5000)
          throw Error(
            "More than 5,000 matches. Narrow ambiguous aliases or use a smaller listing.",
          );
      }
  }
  return matches;
}
export const keyOf = (t: { row: string | null; party: string }) =>
  t.row + "/" + t.party;
export function outstanding(p: Related, rows: Listing[]) {
  const tested = new Set(p.tests.filter((t) => t.row).map(keyOf));
  return candidates(p.parties, rows).filter((t) => !tested.has(keyOf(t)));
}
export function pathFor(v: Party, parties: Party[]) {
  const byId = new Map(parties.map((p) => [p.id, p]));
  const path = [v];
  const seen = new Set([v.id]);
  while (v.via) {
    const parent = byId.get(v.via);
    if (!parent || seen.has(parent.id))
      throw Error(
        "Connect each party to the audited entity without circular links.",
      );
    seen.add(parent.id);
    path.push(parent);
    v = parent;
  }
  return path.reverse();
}
export function testAmount(t: Test, rows: Map<string, Listing>) {
  if (t.row) {
    const e = rows.get(t.row);
    return e ? BigInt(e.payload.value.cents) : null;
  }
  try {
    return BigInt(toCents(t.amount));
  } catch {
    return null;
  }
}
export const confirmed = (t: Test) =>
  t.result !== "Pending" && t.result !== "Unrelated";
export function exposure(p: Related, rows: Map<string, Listing>) {
  const counted = new Set<string>();
  let net = 0n,
    gross = 0n;
  for (const t of p.tests) {
    if (!confirmed(t) || (t.row && counted.has(t.row))) continue;
    const amount = testAmount(t, rows);
    if (amount === null) continue;
    if (t.row) counted.add(t.row);
    net += amount;
    gross += amount < 0n ? -amount : amount;
  }
  return { net, gross };
}
function problem(p: Related) {
  if (new TextEncoder().encode(JSON.stringify(p)).byteLength > 25000000)
    return "Limit a related party revision to 25 MB.";
  if (p.population.some((v, i) => i > 0 && v <= p.population[i - 1]))
    return "Use unique sorted listing revisions.";
  const ids = new Set(p.parties.map((v) => v.id));
  if (
    ids.size !== p.parties.length ||
    new Set(p.tests.map((v) => v.id)).size !== p.tests.length
  )
    return "Duplicate party or test ID.";
  const pairs = new Set<string>(),
    rows = new Set(p.population);
  for (const v of p.parties) {
    if ([v.name, ...v.aliases].some((n) => !normal(n)))
      return "Names and aliases must contain letters or digits.";
    try {
      pathFor(v, p.parties);
    } catch (e) {
      return (e as Error).message;
    }
    if (p.ready && !v.basis)
      return "Explain the relationship and evidence for " + v.name + ".";
    if (p.ready && v.origin === "Previously undisclosed" && !v.response)
      return (
        "Document the investigation of " +
        v.name +
        " and the response to non-disclosure."
      );
  }
  for (const t of p.tests) {
    if (!ids.has(t.party)) return "Select an existing party for every test.";
    if (t.row) {
      if (!rows.has(t.row) || pairs.has(keyOf(t)))
        return "Use a listing row once per party and only within this population.";
      if (t.reference || t.date || t.amount)
        return "Use original amounts and references for listing items.";
      pairs.add(keyOf(t));
    }
    if (!p.ready) continue;
    if (
      !t.row &&
      (!t.reference || !t.date || testAmount(t, new Map()) === null)
    )
      return "Provide the date, signed AUD amount and source for each additional transaction.";
    if (t.result === "Pending" || !t.finding)
      return "Resolve each test and explain the evidence or exclusion.";
    if (!confirmed(t)) continue;
    if (!t.paper) return "Link a workpaper for each related transaction.";
    if (t.omitted && !t.response)
      return "Investigate omitted transactions and record the response.";
    if (t.arm && !t.support)
      return "Evaluate the evidence for each arm’s length assertion.";
    if (
      t.result === "Significant outside normal course" &&
      (!t.risk || !t.terms || !t.approval)
    )
      return "Link a significant risk and evaluate contracts, business rationale and authorisation.";
  }
  if (!p.ready) return "";
  if (!p.paper)
    return "Link the workpaper supporting the related party assessment.";
  for (const [k, label] of Object.entries(procedures))
    if (!p[k as keyof typeof procedures])
      return "Complete the assessment of " + label.toLowerCase() + ".";
  return "";
}
export const relatedSchema = schema.superRefine((p, ctx) => {
  const message = problem(p);
  if (message) ctx.addIssue({ code: "custom", message });
});
export function reviewRefs(p: Related) {
  return [
    ...new Set(
      [p.paper, ...p.tests.flatMap((t) => [t.paper, t.risk])].filter(
        (v): v is string => !!v,
      ),
    ),
  ];
}
export function relatedRefs(p: Related) {
  return [...p.population, ...reviewRefs(p)];
}
export function validateRelated(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (
    p.kind !== "related" ||
    e.target !== relatedTarget(e.eng) ||
    !identity(e.by)
  )
    throw Error("Invalid related party target or preparer.");
  if (e.parents.length > 1 && !p.resolution)
    throw Error("Explain how you reconciled the competing registers.");
  function get(id: string) {
    const v = byId.get(id);
    if (!v || v.eng !== e.eng) throw Error("Missing related party source.");
    return v;
  }
  const rows = listingEvents(p.population.map(get));
  if (
    rows.length !== p.population.length ||
    rows.some((v) => v.payload.value.currency !== "AUD")
  )
    throw Error("Invalid related party listing.");
  if (p.ready && outstanding(p, rows).length)
    throw Error("Resolve every supplier name and alias match.");
  function paper(id: string | null) {
    if (!id) return;
    const v = get(id).payload;
    if (v.kind !== "paper" || !v.ready)
      throw Error("Invalid related party workpaper.");
  }
  paper(p.paper);
  for (const t of p.tests) {
    paper(t.paper);
    if (t.risk) {
      const v = get(t.risk).payload;
      if (
        v.kind !== "risk" ||
        !v.ready ||
        v.retirement ||
        v.assessment !== "Significant"
      )
        throw Error("Select an active significant risk.");
    }
  }
}
export function relatedState(
  events: Event[],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
) {
  const versions =
    [...heads.values()].find((g) => g[0].payload.kind === "related") ?? [];
  const e = versions[0],
    p = e?.payload.kind === "related" ? e.payload : undefined;
  function statusOf() {
    if (!p) return "Not started";
    if (versions.length !== 1) return "Conflict";
    if (!p.ready) return "Draft";
    const rows = listingEvents(events);
    if (
      rows.length !== p.population.length ||
      p.population.some((id) => byId.get(id)?.payload.kind !== "row")
    )
      return "Reassess";
    for (const id of reviewRefs(p)) {
      const v = byId.get(id),
        active = v && heads.get(v.target);
      if (
        !v ||
        active?.length !== 1 ||
        active[0].id !== id ||
        invalid.has(v.target)
      )
        return "Reassess";
      if (!approved.has(id)) return "Pending source review";
    }
    return approved.has(e.id) ? "Reviewed" : "Awaiting review";
  }
  const status = statusOf();
  return {
    versions,
    status,
    blocked: !!p && status !== "Reviewed",
    id: status === "Reviewed" ? e.id : undefined,
  };
}
