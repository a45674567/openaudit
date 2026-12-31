import { groupStatements } from "./group-statements.ts";
import { z } from "zod";
import { compareConsolidation } from "./group.ts";
import { decimal } from "./core.ts";
import { toCents, trial } from "./balance.ts";
export const columns = [
  "entity",
  "account",
  "group",
  "currency",
  "opening",
  "closing",
  "open_rate",
  "close_rate",
  "basis",
  "journal",
];
type Pair = { opening: bigint; closing: bigint };
const zero = () => ({ opening: 0n, closing: 0n });
const unit = 100000000n;
function rate(raw: string) {
  if (!/^\d{1,7}(\.\d{1,8})?$/.test(raw))
    throw Error("Use positive AUD rates to eight places.");
  const [i, f = ""] = raw.split(".");
  const n = BigInt(i + f.padEnd(8, "0"));
  if (n === 0n) throw Error("Zero exchange rate.");
  return n;
}
function fx(value: bigint, r: bigint) {
  const result = ((value < 0n ? -value : value) * r + unit / 2n) / unit;
  return value < 0n ? -result : result;
}
const periods = ["opening", "closing"] as const;
function add(total: Pair, change: Pair) {
  for (const k of periods) total[k] += change[k];
}
function display(v: Pair) {
  return { opening: decimal(v.opening), closing: decimal(v.closing) };
}
function safe(v: string) {
  return /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,79}$/.test(v);
}
export const extendedColumns = [...columns, "counterparty"];
type Trial = z.infer<typeof trial>;
type Line = {
  entity: string;
  account: string;
  group: string;
  basis: string;
  journal: string;
  currency: string;
  counterparty: string;
  localOpening: string;
  localClosing: string;
  openRate: string;
  closeRate: string;
  opening: string;
  closing: string;
  activity: string;
  exchange: string;
  rounding: string;
};
function accountKey(entity: string, account: string) {
  return JSON.stringify([entity, account]);
}
export function combineEntities(
  input: string[][],
  reserve: string,
  baseline?: Trial,
) {
  const declared = input[0]?.length === extendedColumns.length;
  const headings = declared ? extendedColumns : columns;
  if (
    !safe(reserve) ||
    input.length < 3 ||
    input.length > 50001 ||
    input[0].length !== headings.length ||
    headings.some((v, i) => v !== input[0][i].trim().toLowerCase())
  )
    throw Error("Check the group headings, reserve and row count.");
  const totals = new Map<string, Pair>(),
    units = new Map<
      string,
      { currency: string; local: Pair; converted: Pair }
    >(),
    journals = new Map<string, Pair>(),
    seen = new Set<string>(),
    rates = new Map<string, string>();
  const detail: Line[] = [];
  function post(group: string, amount: Pair) {
    const slot = totals.get(group) ?? zero();
    add(slot, amount);
    totals.set(group, slot);
  }
  for (let i = 1; i < input.length; i++) {
    const row = input[i].map((v) => v.trim());
    // XLSX can omit trailing blank cells.
    while (row.length >= 9 && row.length < headings.length) row.push("");
    const [
      entity,
      account,
      group,
      currency,
      start,
      end,
      a,
      b,
      basis,
      journal,
      counterparty = "",
    ] = row;
    const line = "Check group line " + (i + 1);
    if (
      row.length !== headings.length ||
      (counterparty !== "" &&
        (!safe(counterparty) || counterparty === entity)) ||
      ![entity, account, group].every(safe) ||
      !/^([A-Z]{3})$/.test(currency) ||
      group === reserve ||
      !["Closing", "Average", "Historical", "Elimination"].includes(basis) ||
      (basis === "Elimination"
        ? !safe(journal) || currency !== "AUD"
        : !!journal)
    )
      throw Error(line);
    const before = rate(a),
      after = rate(b);
    if (
      (currency === "AUD" && (before !== unit || after !== unit)) ||
      (basis === "Historical" && before !== after)
    )
      throw Error(line + " · inconsistent rates");
    if (basis !== "Historical") {
      const key = JSON.stringify([entity, currency, basis]);
      const value = before + "/" + after;
      if (rates.has(key) && rates.get(key) !== value)
        throw Error(line + " · mixed rates for one basis");
      rates.set(key, value);
    }
    const local = {
      opening: BigInt(toCents(start)),
      closing: BigInt(toCents(end)),
    };
    const converted = {
      opening: fx(local.opening, before),
      closing: fx(local.closing, after),
    };
    if (journal) {
      const j = journals.get(journal) ?? zero();
      add(j, converted);
      journals.set(journal, j);
    } else {
      const id = accountKey(entity, account);
      if (seen.has(id)) throw Error(line + " · duplicate component account");
      seen.add(id);
      const u = units.get(entity) ?? {
        currency,
        local: zero(),
        converted: zero(),
      };
      if (u.currency !== currency)
        throw Error(line + " · use one currency per entity");
      add(u.local, local);
      add(u.converted, converted);
      units.set(entity, u);
    }
    post(group, converted);
    // Isolate the effect of the closing rate on the opening balance.
    // Each leg rounds independently, keeping residual cents visible.
    const activity = fx(local.closing - local.opening, after),
      exchange = fx(local.opening, after) - converted.opening;
    detail.push({
      currency,
      counterparty,
      openRate: a,
      closeRate: b,
      localOpening: decimal(local.opening),
      localClosing: decimal(local.closing),
      activity: decimal(activity),
      exchange: decimal(exchange),
      rounding: decimal(
        converted.closing - converted.opening - activity - exchange,
      ),
      entity,
      account,
      group,
      basis,
      journal,
      ...display(converted),
    });
  }
  if (units.size < 2) throw Error("Supply at least two components.");
  for (const r of detail)
    if (r.journal && !units.has(r.entity))
      throw Error("Unknown elimination component.");
  for (const [id, j] of journals)
    if (j.opening || j.closing) throw Error("Unbalanced elimination " + id);
  for (const [entity, u] of units) {
    if (u.local.opening || u.local.closing)
      throw Error("Unbalanced source " + entity);
    if (!u.converted.opening && !u.converted.closing) continue;
    const amount = {
      opening: -u.converted.opening,
      closing: -u.converted.closing,
    };
    post(reserve, amount);
    detail.push({
      entity,
      account: "",
      group: reserve,
      basis: "Translation reserve",
      currency: "AUD",
      counterparty: "",
      openRate: "",
      closeRate: "",
      localOpening: "",
      localClosing: "",
      activity: "",
      exchange: "",
      rounding: "",
      journal: "",
      ...display(amount),
    });
  }
  const lines = trial.parse(
    [...totals].map(([account, p]) => ({
      account,
      opening: String(p.opening),
      closing: String(p.closing),
    })),
  );
  const reconciled = reconcile(detail, units, declared, baseline);
  return {
    ...reconciled,
    declared,
    inputs: input,
    components: units.size,
    journals: journals.size,
    detail,
    rows: lines.map((v) => ({
      account: v.account,
      opening: decimal(BigInt(v.opening)),
      closing: decimal(BigInt(v.closing)),
    })),
  };
}

type Unit = { currency: string; local: Pair; converted: Pair };
function amounts(r: Line) {
  return {
    opening: BigInt(toCents(r.opening)),
    closing: BigInt(toCents(r.closing)),
  };
}
function reconcile(
  detail: Line[],
  units: Map<string, Unit>,
  declared: boolean,
  baseline?: Trial,
) {
  if (units.size > 100)
    throw Error("Limit group preparation to 100 components.");
  const journalRows = new Map<string, Line[]>(),
    sources = new Map<string, Line>();
  const byEntity = new Map<string, Line[]>();
  const posted = new Map<string, Pair>();
  for (const r of detail) {
    if (r.journal) {
      if (!journalRows.has(r.journal)) journalRows.set(r.journal, []);
      journalRows.get(r.journal)!.push(r);
      continue;
    }
    if (!byEntity.has(r.entity)) byEntity.set(r.entity, []);
    byEntity.get(r.entity)!.push(r);
    if (r.account) sources.set(accountKey(r.entity, r.account), r);
    if (r.counterparty && !units.has(r.counterparty))
      throw Error("Unknown counterparty for " + r.entity + " · " + r.account);
  }
  const codes = new Map(
    [...units.keys()]
      .sort()
      .map((entity, i) => [entity, "C" + String(i + 1).padStart(3, "0")]),
  );
  const adjustments: {
    journal: string;
    component: string;
    account: string;
    opening: string;
    closing: string;
    reason: string;
  }[] = [];
  for (const [id, lines] of journalRows) {
    const entities = [...new Set(lines.map((r) => r.entity))];
    if (entities.length !== 2)
      throw Error(
        "Use two different components per elimination journal · " + id,
      );
    const seen = new Set<string>();
    const active = new Map<string, Pair>();
    for (const r of lines) {
      const key = accountKey(r.entity, r.account),
        source = sources.get(key);
      if (!source || source.group !== r.group)
        throw Error(
          "Check the source account and group mapping for " +
            id +
            " · " +
            r.entity +
            " · " +
            r.account,
        );
      if (seen.has(key)) throw Error("Duplicate account in elimination " + id);
      seen.add(key);
      const other = entities.find((e) => e !== r.entity)!;
      if (
        (declared &&
          (!source.counterparty ||
            (r.counterparty && r.counterparty !== other))) ||
        (source.counterparty && source.counterparty !== other)
      )
        throw Error(
          "Check the counterparty for " +
            id +
            " · " +
            r.entity +
            " · " +
            r.account,
        );
      // Ten-column files have no declarations. Infer only from the paired
      // journal, and explicitly identify this narrower scope in the result.
      source.counterparty = other;
      r.counterparty = other;
      const amount = amounts(r);
      if (!amount.opening && !amount.closing)
        throw Error("Empty elimination line in " + id);
      if (!posted.has(key)) posted.set(key, zero());
      add(posted.get(key)!, amount);
      if (!active.has(r.entity)) active.set(r.entity, zero());
      add(active.get(r.entity)!, amount);
      adjustments.push({
        journal: id,
        component: codes.get(r.entity)!,
        account: r.group,
        opening: r.opening,
        closing: r.closing,
        reason: r.account + " · eliminate with " + other,
      });
    }
    for (const k of periods)
      if (
        lines.some((r) => amounts(r)[k] !== 0n) &&
        !active.get(entities[0])![k]
      )
        throw Error(
          "Journal " + id + " must offset the two components in " + k + ".",
        );
  }
  if (adjustments.length > 10000)
    throw Error("Limit elimination entries to 10,000 lines.");
  const matches = [...sources.entries()].flatMap(([key, r]) => {
    if (!r.counterparty) return [];
    const journal = posted.get(key) ?? zero(),
      residual = amounts(r);
    add(residual, journal);
    return [
      {
        entity: r.entity,
        account: r.account,
        group: r.group,
        counterparty: r.counterparty,
        sourceOpening: r.opening,
        sourceClosing: r.closing,
        eliminatedOpening: decimal(journal.opening),
        eliminatedClosing: decimal(journal.closing),
        residualOpening: decimal(residual.opening),
        residualClosing: decimal(residual.closing),
        status: residual.opening || residual.closing ? "Residual" : "Cleared",
      },
    ];
  });
  const translation = [...units].map(([entity, u]) => {
    let activity = 0n,
      exchange = 0n,
      rounding = 0n;
    for (const r of byEntity.get(entity)!) {
      if (!r.account) continue;
      activity += BigInt(toCents(r.activity));
      exchange += BigInt(toCents(r.exchange));
      rounding += BigInt(toCents(r.rounding));
    }
    const { opening, closing } = u.converted;
    if (opening + activity + exchange + rounding !== closing)
      throw Error("Translation movement mismatch for " + entity);
    return {
      entity,
      currency: u.currency,
      opening: decimal(-opening),
      activity: decimal(activity),
      exchange: decimal(exchange),
      rounding: decimal(rounding),
      closing: decimal(-closing),
    };
  });
  const trials = [...byEntity].map(([entity, lines]) => {
    const totals = new Map<string, Pair>();
    for (const r of lines) {
      if (!totals.has(r.group)) totals.set(r.group, zero());
      add(totals.get(r.group)!, amounts(r));
    }
    const rows = [...totals].map(([account, v]) => ({
      account,
      ...display(v),
    }));
    return { entity, code: codes.get(entity)!, rows };
  });
  if (trials.reduce((sum, t) => sum + t.rows.length, 0) > 50000)
    throw Error("Limit translated component accounts to 50,000.");
  const asCents = (r: {
    account: string;
    opening: string;
    closing: string;
  }) => ({
    account: r.account,
    opening: toCents(r.opening),
    closing: toCents(r.closing),
  });
  const mapped = trials.map((t) => trial.parse(t.rows.map(asCents)));
  if (baseline) {
    const sum = zero();
    for (const r of trial.parse(baseline)) {
      if (!safe(r.account))
        throw Error("Use plain group account codes for comparison.");
      add(sum, { opening: BigInt(r.opening), closing: BigInt(r.closing) });
    }
    if (sum.opening || sum.closing)
      throw Error("Balance the independent group trial in both periods.");
  }
  const comparison = baseline
    ? compareConsolidation(mapped, adjustments.map(asCents), baseline).rows.map(
        (r) => ({
          account: r.account,
          calculatedOpening: decimal(
            r.components.opening + r.adjustments.opening,
          ),
          expectedOpening: decimal(r.expected.opening),
          calculatedClosing: decimal(
            r.components.closing + r.adjustments.closing,
          ),
          expectedClosing: decimal(r.expected.closing),
          differenceOpening: decimal(r.opening),
          differenceClosing: decimal(r.closing),
          status: r.status,
        }),
      )
    : [];

  return {
    trials,
    adjustments,
    matches,
    translation,
    comparison,
    exceptions:
      matches.filter((r) => r.status !== "Cleared").length +
      comparison.filter((r) => r.status !== "Agreed").length,
  };
}

export const groupKey = "org.openaudit.group-preparation";
const file = {
  source: z.string().trim().min(1).max(512),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
};
const original = z.strictObject({
  version: z.literal(1),
  ...file,
  reserve: z.string().max(80),
  inputs: z.array(z.array(z.string().max(128)).max(11)).max(50001),
  baseline: z.strictObject({ ...file, rows: trial }).nullable(),
  period: z.iso.date(),
  rates: z.string().trim().min(1).max(1000),
});
const schedule = (width: number, limit: number) =>
  z.strictObject({
    ...file,
    rows: z
      .array(z.array(z.string().max(128)).max(width))
      .min(2)
      .max(limit),
  });
export const groupPreparation = z.discriminatedUnion("version", [
  original,
  original.extend({
    version: z.literal(2),
    baseline: original.shape.baseline.unwrap(),
    captions: schedule(3, 10001),
    flows: schedule(10, 203),
  }),
]);
export type GroupPreparation = z.infer<typeof groupPreparation>;
export function calculateGroup(raw: unknown) {
  const record = groupPreparation.parse(raw);
  if (new TextEncoder().encode(JSON.stringify(record)).length > 15000000)
    throw Error("Limit the saved group preparation to 15 MB.");
  const result = combineEntities(
    record.inputs,
    record.reserve,
    record.baseline?.rows,
  );
  const statements =
    record.version === 2 && !result.exceptions
      ? groupStatements(record, result)
      : undefined;
  return {
    ...result,
    statements,
    exceptions: result.exceptions + (statements?.exceptions ?? 0),
  };
}
export function reviewGroup(raw: unknown) {
  const result = calculateGroup(raw);
  if (result.exceptions)
    throw Error(
      "There are unresolved group differences. Correct the sources before saving.",
    );
  return result;
}
