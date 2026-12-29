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
export function combineEntities(input: string[][], reserve: string) {
  if (
    !safe(reserve) ||
    input.length < 3 ||
    input.length > 50001 ||
    input[0].map((v) => v.trim().toLowerCase()).join("|") !== columns.join("|")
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
  const detail: {
    entity: string;
    account: string;
    group: string;
    basis: string;
    journal: string;
    opening: string;
    closing: string;
  }[] = [];
  function post(group: string, amount: Pair) {
    const slot = totals.get(group) ?? zero();
    add(slot, amount);
    totals.set(group, slot);
  }
  for (let i = 1; i < input.length; i++) {
    const row = input[i].map((v) => v.trim());
    // XLSX can omit the trailing blank journal cell.
    if (row.length === 9) row.push("");
    const [entity, account, group, currency, start, end, a, b, basis, journal] =
      row;
    const line = "Check group line " + (i + 1);
    if (
      row.length !== 10 ||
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
      const id = JSON.stringify([entity, account]);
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
    detail.push({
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
  return {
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
