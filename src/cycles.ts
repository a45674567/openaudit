import { z } from "zod";
import { toCents } from "./balance.ts";
import { decimal } from "./core.ts";
export const cycles = {
  Purchases: ["Order", "Receipt", "Invoice", "Payment"],
  Sales: ["Order", "Dispatch", "Invoice", "Receipt"],
  Payroll: ["Approved", "Gross", "Deduction", "Net", "Payment"],
};
export const routineKey = "org.openaudit.cycle";
export const config = z
  .strictObject({
    cycle: z.enum(["Purchases", "Sales", "Payroll"]),
    asOf: z.iso.date(),
    days: z.int().min(0).max(3650),
    threshold: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
    next: z.union([z.literal(""), z.iso.date()]),
  })
  .refine(
    (d) => !d.next || d.next > d.asOf,
    "Set the next run after the cutoff.",
  );
export type Routine = z.infer<typeof config>;
export function cycleTest(data: string[][], rules: Routine) {
  const { cycle, asOf, days, threshold } = config.parse(rules);
  const names = ["reference", "party", "stage", "date", "amount", "sequence"];
  if (
    data.length < 2 ||
    data.length > 50001 ||
    data[0].map((v) => v.trim().toLowerCase()).join(",") !== names.join(",")
  )
    throw Error("Expected " + names.join(",") + " and 1–50,000 lines.");
  const required = cycles[cycle],
    optional = cycle === "Payroll" ? [] : ["Credit"];
  const groups = new Map<
    string,
    {
      reference: string;
      party: string;
      lines: number[];
      sum: Map<string, bigint>;
      dates: Map<string, string>;
    }
  >();
  const numbers = new Map<string, { value: number; line: number }[]>();
  for (const [i, row] of data.entries()) {
    if (i === 0) continue;
    const [reference, party, stage, date, amount, seq] = row.map((v) =>
      v?.trim(),
    );
    if (
      row.length !== 6 ||
      row.some((v) => v === "[formula]") ||
      !reference ||
      !party ||
      reference.length > 160 ||
      party.length > 160 ||
      ![...required, ...optional].includes(stage) ||
      !z.iso.date().safeParse(date).success ||
      date > asOf ||
      !/^\d{1,12}$/.test(seq)
    )
      throw Error("Invalid fields or date past cutoff · line " + (i + 1));
    let n: bigint;
    try {
      n = BigInt(toCents(amount));
    } catch {
      throw Error("Check the decimal amount on line " + (i + 1));
    }
    if (n < 0n) throw Error("Use unsigned amounts on line " + (i + 1));
    const id = JSON.stringify([reference, party]);
    const g = groups.get(id) ?? {
      reference,
      party,
      lines: [] as number[],
      sum: new Map<string, bigint>(),
      dates: new Map<string, string>(),
    };
    g.lines.push(i + 1);
    g.sum.set(stage, (g.sum.get(stage) ?? 0n) + n);
    if (!g.dates.has(stage) || date < g.dates.get(stage)!)
      g.dates.set(stage, date);
    groups.set(id, g);
    if (!numbers.has(stage)) numbers.set(stage, []);
    numbers.get(stage)!.push({ value: Number(seq), line: i + 1 });
  }
  const sequence: string[] = [];
  const sequenceLinks: number[][] = [];
  for (const [stage, list] of numbers) {
    list.sort((a, b) => a.value - b.value);
    list.forEach(({ value: n, line }, i) => {
      if (!i) return;
      const last = list[i - 1];
      if (n === last.value || n > last.value + 1) {
        sequence.push(
          stage +
            (n === last.value
              ? " duplicate " + n
              : " missing " + (last.value + 1) + "–" + (n - 1)),
        );
        sequenceLinks.push([last.line, line]);
      }
    });
  }
  const pivot = new Map<
    string,
    { count: number; flagged: number; net: bigint; open: bigint }
  >();
  const rows = Array.from(groups.values(), (g) => {
    const amount = (k: string) => g.sum.get(k) ?? 0n;
    const payroll = cycle === "Payroll",
      net = payroll
        ? amount("Gross") - amount("Deduction")
        : amount("Invoice") - amount("Credit");
    const paid = amount(cycle === "Sales" ? "Receipt" : "Payment");
    const open = net - paid;
    const flags = required
      .filter((v) => !g.sum.has(v))
      .map((k) => "Missing " + k);
    const dates = required.flatMap((k) => g.dates.get(k) ?? []);
    if (dates.some((v, i) => i > 0 && dates[i - 1] > v))
      flags.push("Out of order");
    if (payroll) {
      if (amount("Approved") !== amount("Gross"))
        flags.push("Unauthorised variance");
      if (net < 0n) flags.push("Deductions exceed gross");
      if (net !== amount("Net")) flags.push("Net pay variance");
    } else if (
      amount("Order") !== amount(required[1]) ||
      amount("Order") !== amount("Invoice")
    )
      flags.push("Three-way variance");
    if (open !== 0n) flags.push("Outstanding difference");
    const date = g.dates.get(payroll ? "Gross" : "Invoice");
    const age = date ? (Date.parse(asOf) - Date.parse(date)) / 86400000 : null;
    if (age !== null && age > days && open > 0n) flags.push("Overdue");
    const band = net >= BigInt(toCents(threshold)) ? "Upper" : "Lower";
    const group = pivot.get(g.party) ?? {
      count: 0,
      flagged: 0,
      net: 0n,
      open: 0n,
    };
    group.count++;
    group.flagged += Number(!!flags.length);
    group.net += net;
    group.open += open;
    pivot.set(g.party, group);
    return {
      reference: g.reference,
      party: g.party,
      lines: g.lines,
      stages: Object.fromEntries([...g.sum].map(([k, n]) => [k, decimal(n)])),
      net: decimal(net),
      open: decimal(open),
      age,
      band,
      flags,
    };
  });
  const parties = Array.from(pivot, ([party, v]) => ({
    party,
    ...v,
    net: decimal(v.net),
    open: decimal(v.open),
  }));
  return {
    rules,
    sequence,
    sequenceLinks,
    rows,
    parties,
    flagged: rows.filter((v) => v.flags.length).length,
  };
}
