export function levels(benchmark: number, rate: number, performance: number) {
  const percent = (n: number, bp: number) =>
    Number((BigInt(n) * BigInt(bp) + 5000n) / 10000n);
  const overall = percent(benchmark, rate);
  return { overall, performance: percent(overall, performance) };
}
