import { current, type Event, type Row } from "./core.ts";
import { hash } from "./bytes.ts";

export type Payload = Event["payload"];
export type Item<K extends Payload["kind"]> = Extract<Payload, { kind: K }>;
export type Append = (
  p: Payload,
  target?: string,
  parents?: string[],
) => Promise<void>;
export function levels(benchmark: number, rate: number, performance: number) {
  const percent = (n: number, bp: number) =>
    Number((BigInt(n) * BigInt(bp) + 5000n) / 10000n);
  const overall = percent(benchmark, rate);
  return { overall, performance: percent(overall, performance) };
}
export function readiness(events: Event[]) {
  const { heads, state, rows, approved } = current(events);
  const groups = [...heads.values()],
    papers = groups.filter((g) => g[0].payload.kind === "paper");
  const thresholds = groups
    .filter((g) => g[0].payload.kind === "threshold")
    .flat();
  const invalid = new Set<string>(),
    addressed = new Set<string>();
  let exposure = 0n,
    net = 0n,
    reviewed = 0;
  for (const group of papers) {
    const e = group[0],
      p = e.payload;
    if (p.kind !== "paper") continue;
    if (
      group.length > 1 ||
      p.evidence.some(
        (l) =>
          state(l.row).versions.length !== 1 ||
          state(l.row).versions[0].id !== l.revision,
      )
    )
      invalid.add(e.target);
    if (group.length === 1 && !p.corrected) {
      exposure += BigInt(Math.abs(p.adjustment));
      net += BigInt(p.adjustment);
    }
    if (p.ready && !invalid.has(e.target) && approved.has(e.id)) {
      reviewed++;
      for (const l of p.evidence) addressed.add(l.row);
    }
  }
  const outstanding = rows.filter(
    (r) =>
      state(r.id).status !== "Reviewed" ||
      (state(r.id).decision?.status !== "Matched" && !addressed.has(r.id)),
  ).length;
  const issues: string[] = [];
  const reconciled = new Set(
    events.flatMap((e) =>
      e.payload.kind === "resolution" ? [e.payload.source] : [],
    ),
  );
  const balances = groups.filter((g) => g[0].payload.kind === "balance");
  if (balances.some((g) => g.length !== 1 || !approved.has(g[0].id)))
    issues.push(
      "Independently review each trial balance reconciliation in Analytics.",
    );
  if (!papers.length || reviewed !== papers.length)
    issues.push("Complete and independently review each workpaper.");
  if (thresholds.length !== 1 || !approved.has(thresholds[0].id))
    issues.push("Set and review materiality.");
  if (groups.some((g) => g.length > 1))
    issues.push("Resolve conflicting revisions.");
  if (outstanding)
    issues.push(outstanding + " transaction(s) need matching or review.");
  if (
    events.some(
      (e) =>
        !reconciled.has(e.id) &&
        e.payload.kind === "ledger" &&
        (e.payload.rejected || e.payload.imbalances || !e.payload.accepted),
    )
  )
    issues.push("Resolve ledger reconciliation exceptions.");
  if (
    events.some(
      (e) =>
        !reconciled.has(e.id) &&
        e.payload.kind === "batch" &&
        e.payload.rejected.length,
    )
  )
    issues.push("Document rejected import rows in your quality assessment.");
  const basis = events
    .filter((e) => e.payload.kind !== "checkpoint")
    .map((e) => e.id)
    .sort();
  const checkpoints = events.filter((e) => e.payload.kind === "checkpoint");
  const signed = issues.length
    ? []
    : checkpoints.filter(
        (e) =>
          e.payload.kind === "checkpoint" &&
          e.payload.basis.length === basis.length &&
          e.payload.basis.every((v, i) => v === basis[i]),
      );
  return {
    balances,
    papers,
    thresholds,
    issues,
    invalid,
    reviewed,
    net,
    exposure,
    basis,
    signed,
    checkpoints,
  };
}
export async function draw(
  rows: Row[],
  method: Item<"sample">["method"],
  size: number,
  seed: string,
) {
  const ordered = [...rows].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const n = ordered.length;
  if (!Number.isSafeInteger(size) || size < 1 || size > n)
    throw Error("Choose a size within the population.");
  const encode = (s: string) => new TextEncoder().encode(s);
  const population = await hash(
    encode(JSON.stringify(ordered.map((r) => [r.id, r.cents, r.currency]))),
  );
  // Use deterministic random integers with rejection to avoid rounding bias.
  let block = 0,
    words: bigint[] = [];
  async function below(bound: bigint) {
    const range = 1n << 64n,
      limit = range - (range % bound);
    if (bound <= 0n || bound > range) throw Error("Population out of range");
    while (true) {
      if (!words.length) {
        const buffer = await crypto.subtle.digest(
          "SHA-256",
          encode(seed + ":" + block++),
        );
        const v = new DataView(buffer);
        words = [0, 8, 16, 24].map((offset) => v.getBigUint64(offset));
      }
      const value = words.shift()!;
      if (value < limit) return value % bound;
    }
  }
  async function shuffle(values: Row[], count: number) {
    for (let i = 0; i < count; i++) {
      const j = i + Number(await below(BigInt(values.length - i)));
      [values[i], values[j]] = [values[j], values[i]];
    }
    return values.slice(0, count).map((r) => r.id);
  }
  let selected: string[] = [];
  if (method === "Random") selected = await shuffle(ordered, size);
  else if (method === "Stratified") {
    const bins = [
      ordered.filter((r) => Math.abs(r.cents) < 100000),
      ordered.filter((r) => Math.abs(r.cents) >= 100000),
    ].filter((a) => a.length);
    if (size < bins.length)
      throw Error("Include at least one item per occupied stratum.");
    const first = Math.min(
      bins[0].length,
      Math.max(
        1,
        size - (bins[1]?.length || 0),
        Math.min(size - 1, Math.round((size * bins[0].length) / n)),
      ),
    );
    selected = await shuffle(bins[0], first);
    if (bins[1]) selected.push(...(await shuffle(bins[1], size - first)));
  } else {
    const weights = ordered.map((r) =>
      method === "Systematic" ? 1n : BigInt(r.cents),
    );
    if (weights.some((w) => w <= 0n))
      throw Error(
        "Monetary unit selection requires a strictly positive population.",
      );
    const total = weights.reduce((a, b) => a + b),
      start = await below(total);
    let i = 0,
      cumulative = weights[0];
    for (let j = 0; j < size; j++) {
      const pos = (start + BigInt(j) * total) / BigInt(size);
      while (pos >= cumulative) cumulative += weights[++i];
      selected.push(ordered[i].id);
    }
  }
  return { method, size, seed, population, selected, count: n };
}
