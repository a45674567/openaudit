import { toCents } from "./balance.ts";
import { decimal } from "./core.ts";
import {
  classes,
  presentationSign,
  statements,
  type Figure,
} from "./reporting.ts";
import type { combineEntities, GroupPreparation } from "./organisation.ts";

export const captionFields = ["account", "caption", "section"];
export const flowFields = [
  "entity",
  "period",
  "operating",
  "investing",
  "financing",
  "exchange",
  "owners",
  "opening_cash",
  "opening_equity",
  "opening_reserve",
];
const movement = "Translation movement";
const periods = ["prior", "current"] as const;
type Pair = { prior: bigint; current: bigint };
const zero = (): Pair => ({ prior: 0n, current: 0n });
const show = (p: Pair) => ({
  prior: decimal(p.prior),
  current: decimal(p.current),
});
const cents = (s: string) => BigInt(toCents(s));
type RecordV2 = Extract<GroupPreparation, { version: 2 }>;
type TrialResult = ReturnType<typeof combineEntities>;
type Amounts = { account: string; opening: string; closing: string };
function rows(file: RecordV2["flows"], fields: string[]) {
  const [head, ...data] = file.rows;
  if (
    !head ||
    head.length !== fields.length ||
    fields.some((k, i) => head[i].trim().toLowerCase() !== k)
  )
    throw Error(
      "Expected columns in " + file.source + " · " + fields.join(","),
    );
  return data.map((line, i) => {
    if (line.length !== fields.length || line.some((s) => !s.trim()))
      throw Error(
        file.source +
          " · complete every field on row " +
          (i + 2) +
          ". Use explicit zeros.",
      );
    return line.map((s) => s.trim());
  });
}
function classify(d: RecordV2, trial: Amounts[]) {
  const pending = new Set(trial.map((t) => t.account));
  const captions = new Map<string, Figure["section"]>(),
    mapping = new Map<string, string>();
  for (const [account, caption, section] of rows(d.captions, captionFields)) {
    if (!pending.delete(account))
      throw Error("Duplicate or unknown group account · " + account);
    const kind = classes.find((v) => v === section);
    if (
      !kind ||
      kind === "Unassigned" ||
      (account === d.reserve && kind !== "Equity")
    )
      throw Error(
        "Check the section for " + account + ". Map the reserve to Equity.",
      );
    if (
      !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} &.,()'’/-]{0,119}$/u.test(caption) ||
      caption === movement ||
      (captions.has(caption) && captions.get(caption) !== kind)
    )
      throw Error("Use a plain caption in one section only · " + account);
    captions.set(caption, kind);
    mapping.set(account, caption);
  }
  if (pending.size)
    throw Error("Missing statement mapping for " + [...pending][0]);
  if (captions.size > 150)
    throw Error("Group accounts into at most 150 captions.");
  captions.set(movement, "Other comprehensive income");
  return { captions, mapping };
}

const keys = [
  "operating",
  "investing",
  "financing",
  "exchange",
  "owners",
  "openingCash",
  "openingEquity",
  "openingReserve",
] as const;
type Flows = Record<(typeof keys)[number], bigint>;
const empty = () => Object.fromEntries(keys.map((k) => [k, 0n])) as Flows;
function schedules(d: RecordV2, entities: string[]) {
  const schedules = new Map<
    string,
    Partial<Record<"prior" | "current", Flows>>
  >();
  const total = { prior: empty(), current: empty() };
  for (const [entity, period, ...values] of rows(d.flows, flowFields)) {
    if (
      !entities.includes(entity) ||
      (period !== "prior" && period !== "current")
    )
      throw Error(
        "Supply prior and current movements for each component and * for eliminations.",
      );
    const item = schedules.get(entity) ?? {};
    if (item[period])
      throw Error("Duplicate movements · " + entity + " · " + period);
    const f = empty();
    for (const [i, key] of keys.entries()) {
      try {
        f[key] = cents(values[i]);
      } catch {
        throw Error(
          "Check " + entity + " · " + period + " · " + flowFields[i + 2],
        );
      }
      total[period][key] += f[key];
    }
    if (entity === "*" && f.openingReserve)
      throw Error("Eliminations cannot introduce a translation reserve.");
    item[period] = f;
    schedules.set(entity, item);
  }
  return [
    ...entities.map((entity) => {
      const s = schedules.get(entity);
      if (!s?.current || !s.prior)
        throw Error(
          "Missing movements for " +
            entity +
            ". Supply prior and current rows.",
        );
      return { current: s.current, prior: s.prior };
    }),
    total,
  ];
}

export function groupStatements(d: RecordV2, result: TrialResult) {
  if (!result.declared || !result.comparison.length || result.exceptions)
    throw Error(
      "Reconcile a declared listing with an independent group trial first.",
    );
  const { captions, mapping } = classify(d, result.rows);
  const components = result.trials
    .slice()
    .sort((a, b) => (a.code < b.code ? -1 : 1));
  const columns = [
    ...components.map(({ code, entity }) => ({ code, entity })),
    { code: "ELIM", entity: "Eliminations" },
    { code: "GROUP", entity: "Consolidated" },
  ];
  const flows = schedules(d, [...components.map((t) => t.entity), "*"]);
  // Calculate the last column independently from the supplied trial.
  const inputs = [
    ...components.map((t) => t.rows),
    result.adjustments,
    d.baseline.rows.map((r) => ({
      account: r.account,
      opening: decimal(BigInt(r.opening)),
      closing: decimal(BigInt(r.closing)),
    })),
  ];
  const checks: {
    code: string;
    label: string;
    prior: string;
    current: string;
  }[] = [];
  function check(code: string, label: string, amount: Pair) {
    checks.push({ code, label, ...show(amount) });
  }
  const rendered = inputs.map((trial, i) => {
    const { code } = columns[i],
      { prior, current } = flows[i];
    const totals = new Map<string, Pair>();
    const reserve = zero();
    for (const row of trial) {
      const caption = mapping.get(row.account)!,
        sign = presentationSign(captions.get(caption)!);
      const p = totals.get(caption) ?? zero();
      p.prior += cents(row.opening) * sign;
      p.current += cents(row.closing) * sign;
      totals.set(caption, p);
      if (row.account === d.reserve) {
        reserve.prior += cents(row.opening) * sign;
        reserve.current += cents(row.closing) * sign;
      }
    }
    // The trial includes the closing reserve. Only the movement belongs
    // in OCI. Leave the brought-forward portion in the equity caption.
    const delta = {
      prior: reserve.prior - prior.openingReserve,
      current: reserve.current - reserve.prior,
    };
    const equity = mapping.get(d.reserve);
    if (equity) {
      const p = totals.get(equity) ?? zero();
      p.prior -= delta.prior;
      p.current -= delta.current;
      totals.set(equity, p);
    } else if (prior.openingReserve)
      throw Error(
        "An opening reserve needs a mapped translation reserve account.",
      );
    totals.set(movement, delta);
    const figures = [...captions].map(([caption, section]) => ({
      caption,
      section,
      ...(totals.get(caption) ?? zero()),
      change: 0n,
    }));
    const flow = (v: Flows) => ({
      operating: String(v.operating),
      investing: String(v.investing),
      financing: String(v.financing),
      exchange: String(v.exchange),
      owners: String(v.owners),
    });
    const s = statements(
      {
        current: flow(current),
        prior: {
          ...flow(prior),
          openingCash: String(prior.openingCash),
          openingEquity: String(prior.openingEquity),
        },
      },
      figures,
    );
    for (const c of s.checks) check(code, c.label, c);
    const priorCash = figures.reduce(
      (n, f) => (f.section === "Cash" ? n + f.prior : n),
      0n,
    );
    const priorEquity = s.lines.find(
      (v) => v.total && v.label === "Total equity",
    )!.prior;
    for (const [label, difference] of [
      ["Opening cash", current.openingCash - priorCash],
      ["Opening equity", current.openingEquity - priorEquity],
      ["Opening reserve", current.openingReserve - reserve.prior],
    ] as const)
      check(code, label, { current: difference, prior: 0n });
    return s.lines;
  });
  const lines = rendered
    .at(-1)!
    .map(({ statement, label, total, caption }, i) => {
      const row = rendered.map((s) => s[i]);
      for (const k of periods)
        if (row.slice(0, -1).reduce((n, v) => n + v[k], 0n) !== row.at(-1)![k])
          throw Error("Component total differs from group trial · " + label);
      if (caption === undefined && captions.has(label))
        throw Error("Rename the caption matching a calculated line · " + label);
      return { statement, label, total, caption, values: row.map(show) };
    });
  const movements = flows.flatMap((pair, i) =>
    periods.map((period) => {
      const values = pair[period];
      return {
        code: columns[i].code,
        entity: columns[i].entity,
        period,
        ...Object.fromEntries(keys.map((k) => [k, decimal(values[k])])),
      };
    }),
  );
  const sources = result.detail.map((r) => ({
    caption: mapping.get(r.group)!,
    section: captions.get(mapping.get(r.group)!)!,
    entity: r.entity,
    account: r.account,
    group: r.group,
    journal: r.journal,
    basis: r.basis,
    prior: r.opening,
    current: r.closing,
  }));
  return {
    columns,
    lines,
    sources,
    movements,
    checks,
    exceptions: checks.filter((c) => c.current !== "0.00" || c.prior !== "0.00")
      .length,
  };
}

export type GroupStatements = ReturnType<typeof groupStatements>;
export function statementRows(report: GroupStatements) {
  return report.lines.flatMap((line) =>
    line.values.map((v, i) => ({
      statement: line.statement,
      label: line.label,
      code: report.columns[i].code,
      entity: report.columns[i].entity,
      ...v,
    })),
  );
}
