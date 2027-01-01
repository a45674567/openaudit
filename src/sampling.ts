import type { Event, Row } from "./core.ts";
import type { Item } from "./audit.ts";
import { hash } from "./bytes.ts";
export function randomBelow(seed: string) {
  const encode = (s: string) => new TextEncoder().encode(s);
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
  return below;
}
export async function shuffle<T>(
  values: T[],
  count: number,
  below: ReturnType<typeof randomBelow>,
) {
  for (let i = 0; i < count; i++) {
    const j = i + Number(await below(BigInt(values.length - i)));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values.slice(0, count);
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
  if (new Set(ordered.map((r) => r.id)).size !== n)
    throw Error("Duplicate population identifier.");
  if (!Number.isSafeInteger(size) || size < 1 || size > n)
    throw Error("Choose a size within the population.");
  const encode = (s: string) => new TextEncoder().encode(s);
  const population = await hash(
    encode(JSON.stringify(ordered.map((r) => [r.id, r.cents, r.currency]))),
  );
  const below = randomBelow(seed);
  async function choose(values: Row[], count: number) {
    return (await shuffle(values, count, below)).map((r) => r.id);
  }
  let selected: string[] = [];
  if (method === "Random") selected = await choose(ordered, size);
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
    selected = await choose(bins[0], first);
    if (bins[1]) selected.push(...(await choose(bins[1], size - first)));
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

type Sample = Item<"sample">;
type Evaluation = Item<"evaluation">;
type Ratio = { n: bigint; d: bigint };
function add(a: Ratio, b: Ratio): Ratio {
  if (a.d === b.d) return { n: a.n + b.n, d: a.d };
  if (!a.n) return b;
  if (!b.n) return a;
  return { n: a.n * b.d + b.n * a.d, d: a.d * b.d };
}
// Pairwise addition keeps denominators manageable for monetary-unit weighting.
function sum(values: Ratio[]): Ratio {
  if (!values.length) return { n: 0n, d: 1n };
  while (values.length > 1) {
    const next: Ratio[] = [];
    for (let i = 0; i < values.length; i += 2)
      next.push(values[i + 1] ? add(values[i], values[i + 1]) : values[i]);
    values = next;
  }
  return values[0];
}
function round({ n, d }: Ratio) {
  return n < 0n ? -((-n + d / 2n) / d) : (n + d / 2n) / d;
}
export function hits(s: Sample) {
  const map = new Map<string, number>();
  for (const id of s.selected) map.set(id, (map.get(id) ?? 0) + 1);
  return map;
}
export function project(
  rows: Row[],
  s: Sample,
  tests: Evaluation["tests"],
  tolerance: number,
) {
  const selections = hits(s);
  const population = new Map(rows.map((r) => [r.id, r]));
  const tested = new Map(tests.map((t) => [t.row, t]));
  if (!Number.isSafeInteger(tolerance) || tolerance <= 0)
    throw Error("Enter a positive tolerable misstatement.");
  if (
    !s.size ||
    s.selected.length !== s.size ||
    rows.length !== s.count ||
    population.size !== s.count ||
    s.size > s.count ||
    tests.length !== selections.size ||
    tested.size !== tests.length ||
    (s.method !== "Monetary unit" && s.size !== selections.size)
  )
    throw Error("Incomplete sample or population.");
  const mus = s.method === "Monetary unit";
  const band = (r: Row) =>
    s.method === "Stratified" && Math.abs(r.cents) >= 100000 ? 1 : 0;
  const counts = [0, 0],
    draws = [0, 0];
  let total = 0n;
  for (const row of rows) {
    if (
      row.currency !== "AUD" ||
      !Number.isSafeInteger(row.cents) ||
      (mus && row.cents <= 0)
    )
      throw Error("Invalid population for this method.");
    total += BigInt(row.cents);
    counts[band(row)]++;
    draws[band(row)] += selections.get(row.id) ?? 0;
  }
  if (counts.some((n, i) => n && !draws[i])) throw Error("Missing stratum.");
  let observed = 0n,
    observedAbsolute = 0n;
  const lines = Array.from(selections, ([id, count]) => {
    const row = population.get(id),
      test = tested.get(id);
    if (
      !row ||
      !test ||
      test.audited === null ||
      !Number.isSafeInteger(test.audited)
    )
      throw Error("Enter an audited amount for every selected item.");
    const error = BigInt(row.cents) - BigInt(test.audited);
    observed += error;
    observedAbsolute += error < 0n ? -error : error;
    const i = band(row);
    const numerator = mus ? total * BigInt(count) : BigInt(counts[i]);
    const denominator = mus
      ? BigInt(s.size) * BigInt(row.cents)
      : BigInt(draws[i]);
    const weight = numerator + "/" + denominator;
    return {
      row,
      test,
      count,
      error,
      weight,
      ratio: { n: error * numerator, d: denominator },
    };
  });
  const over = sum(lines.filter((l) => l.error > 0n).map((l) => l.ratio));
  const under = sum(
    lines
      .filter((l) => l.error < 0n)
      .map((l) => ({ ...l.ratio, n: -l.ratio.n })),
  );
  const gross = add(over, under);
  return {
    lines,
    observed,
    observedAbsolute,
    over: round(over),
    under: round(under),
    net: round(add(over, { n: -under.n, d: under.d })),
    gross: round(gross),
    atLimit: gross.n >= BigInt(tolerance) * gross.d,
  };
}
export function populationRows(members: string[], byId: Map<string, Event>) {
  return members.map((id) => {
    const e = byId.get(id);
    if (!e || e.payload.kind !== "row")
      throw Error("Unknown sample population member.");
    return { ...e.payload.value, id: e.target };
  });
}
export async function verifySample(rows: Row[], s: Sample) {
  if (
    rows.length !== s.count ||
    new Set(rows.map((r) => r.id)).size !== s.count ||
    rows.some((r) => r.currency !== "AUD")
  )
    throw Error("Population changed. Draw a new sample.");
  const replay = await draw(rows, s.method, s.size, s.seed);
  if (
    s.population !== replay.population ||
    s.selected.join() !== replay.selected.join()
  )
    throw Error("Population or selections differ. Draw a new sample.");
}
export function checkTests(
  s: Sample,
  p: Evaluation,
  rows: Row[],
  byId: Map<string, Event>,
) {
  if (p.retired) return;
  const chosen = hits(s);
  const map = new Map(rows.map((r) => [r.id, r]));
  for (const t of p.tests) {
    if (!chosen.delete(t.row))
      throw Error("Duplicate or unselected test item.");
    const decision = t.revision ? byId.get(t.revision) : undefined;
    if (
      t.revision &&
      (decision?.payload.kind !== "decision" || decision.target !== t.row)
    )
      throw Error("Invalid evidence revision.");
    if (
      p.ready &&
      (!decision ||
        decision.payload.kind !== "decision" ||
        (!t.finding &&
          (map.get(t.row)?.cents !== t.audited ||
            decision.payload.value.status !== "Matched")))
    )
      throw Error("Document each difference and evidence exception.");
  }
  if (chosen.size) throw Error("Missing selected item.");
  if (p.ready && project(rows, s, p.tests, p.tolerance!).atLimit && p.scope)
    throw Error(
      "Projected absolute error reaches tolerance. Keep full testing in scope.",
    );
}
export async function validateEvaluation(e: Event, byId: Map<string, Event>) {
  const p = e.payload,
    s = byId.get(e.target)?.payload;
  if (p.kind !== "evaluation" || s?.kind !== "sample")
    throw Error("Missing sample reference.");
  const rows = populationRows(p.members, byId);
  await verifySample(rows, s);
  checkTests(s, p, rows, byId);
}
type State = (id: string) => { versions: Event[] };
export function evaluationStatus(
  group: Event[],
  byId: Map<string, Event>,
  rowCount: number,
  state: State,
  approved: Set<string>,
) {
  if (group.length !== 1) return "Conflict";
  const e = group[0],
    p = e.payload;
  if (p.kind !== "evaluation") throw Error("Expected sample evaluation");
  if (!p.retired) {
    if (p.members.length !== rowCount) return "Population changed";
    if (
      p.tests.some(
        (t) =>
          t.revision &&
          (state(t.row).versions.length !== 1 ||
            state(t.row).versions[0].id !== t.revision),
      )
    )
      return "Evidence changed";
    if (!p.ready) return "Draft";
    const sample = byId.get(e.target)?.payload;
    if (sample?.kind !== "sample") return "Missing sample";
  }
  if (!approved.has(e.id)) return "Awaiting review";
  return p.retired ? "Retired" : "Reviewed";
}

// Exact finite-population discovery design. The probability of missing every
// deviation is C(N - n, D) / C(N, D), with n and D interchangeable.
export function discoverySize(
  population: number,
  deviations: number,
  confidence: number,
) {
  if (
    ![population, deviations, confidence].every(Number.isSafeInteger) ||
    population < 1 ||
    population > 10000000 ||
    deviations < 1 ||
    deviations > population ||
    confidence < 1 ||
    confidence > 99
  )
    throw Error(
      "Check the population, minimum deviation count and whole confidence percentage.",
    );
  function enough(n: number) {
    if (n > population - deviations) return true;
    let miss = 100n,
      threshold = BigInt(100 - confidence);
    const limit = Math.min(n, deviations),
      excluded = Math.max(n, deviations);
    for (let i = 0; i < limit; i++) {
      miss *= BigInt(population - excluded - i);
      threshold *= BigInt(population - i);
      if (miss <= threshold) return true;
    }
    return false;
  }
  let low = 1,
    high = population - deviations + 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (enough(mid)) high = mid;
    else low = mid + 1;
  }
  return low;
}
