import Papa from "papaparse";
import { z } from "zod";
import { hash } from "./bytes.ts";
import { jobSchema, runCycle, type Job } from "./cycle-map.ts";
import { randomBelow, shuffle } from "./sampling.ts";

const serialise = (data: unknown) =>
  new TextEncoder().encode(JSON.stringify(data));
export const reviewDigest = (data: unknown) => hash(serialise(data));

function csv(data: Uint8Array) {
  if (!data.length || data.length > 10000000)
    throw Error("Use nonempty UTF-8 CSV files up to 10 MB each.");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  const table = Papa.parse<string[]>(text, {
    skipEmptyLines: true,
    preview: 50002,
  });
  if (table.errors.length || table.meta.truncated)
    throw Error("Invalid CSV or more than 50,000 records.");
  return table.data;
}

export async function runFiles(
  raw: unknown,
  primary: Uint8Array<ArrayBuffer>,
  secondary?: Uint8Array<ArrayBuffer>,
) {
  const job = jobSchema.parse(raw);
  const analysis = runCycle(csv(primary), job, secondary && csv(secondary));
  const first = await hash(primary),
    second = secondary ? await hash(secondary) : null;
  if (first === second)
    throw Error("Both listings contain the same bytes. Use distinct sources.");
  const sample = job.version === 2 ? job.sample : null;
  const queue = analysis.rows.flatMap((r, i) =>
    r.flags.length
      ? [{ id: "group-" + i, index: i, type: "Flagged group" }]
      : [],
  );
  analysis.sequence.forEach((_, i) =>
    queue.push({ id: "sequence-" + i, index: i, type: "Sequence" }),
  );
  let selected: number[] = [];
  if (sample) {
    const population = analysis.rows
      .flatMap((r, i) =>
        r.flags.length
          ? []
          : [{ key: JSON.stringify([r.reference, r.party]), i }],
      )
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    if (sample.size > population.length)
      throw Error(
        "Sample size exceeds the " + population.length + " unflagged groups.",
      );
    selected = (
      await shuffle(population, sample.size, randomBelow(sample.seed))
    ).map((v) => v.i);
    selected.forEach((i) =>
      queue.push({ id: "group-" + i, index: i, type: "Sample" }),
    );
  }
  // File names and run timestamps are deliberately outside the replay identity.
  const digest = await reviewDigest([
    "OpenAudit cycle 2",
    first,
    second,
    job,
    analysis,
    selected,
    queue,
  ]);
  return {
    job,
    analysis,
    hash: first,
    secondHash: second,
    selected,
    queue,
    digest,
  };
}
export type CycleRun = Awaited<ReturnType<typeof runFiles>>;
export const cycleResponse = z
  .strictObject({
    id: z.string().regex(/^(group|sequence)-\d{1,5}$/),
    status: z.enum(["Explained", "Escalated"]),
    evidence: z.string().trim().min(1).max(120),
    reason: z.string().trim().min(1).max(300),
  })
  .refine(
    (r) => serialise(r).length <= 960,
    "Shorten the evidence and reason.",
  );
export type Response = z.infer<typeof cycleResponse>;
const handoff = z.strictObject({
  format: z.literal("OpenAudit cycle follow-up 1"),
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  entries: z.array(cycleResponse).max(100000),
});
export function restoreFollowUp(run: CycleRun, raw: unknown) {
  const parsed = handoff.safeParse(raw);
  if (!parsed.success)
    throw Error("Check the follow-up format, evidence reference and reason.");
  if (parsed.data.digest !== run.digest)
    throw Error(
      "These responses belong to a different run. Check the inputs, rules and sample.",
    );
  const remaining = new Set(run.queue.map((item) => item.id));
  for (const r of parsed.data.entries)
    if (!remaining.delete(r.id))
      throw Error("Unknown or duplicate follow-up item.");
  return parsed.data.entries;
}
export function followUp(run: CycleRun, entries: Response[]) {
  const value = {
    format: "OpenAudit cycle follow-up 1" as const,
    digest: run.digest,
    entries,
  };
  return { ...value, entries: restoreFollowUp(run, value) };
}

export function dueSlot(job: Job, today: string) {
  const first = job.rules.next;
  if (!first || first > today) return null;
  if (job.version === 1 || job.interval === 0) return first;
  const period = job.interval * 86400000;
  const start = Date.parse(first);
  return new Date(
    start + Math.floor((Date.parse(today) - start) / period) * period,
  )
    .toISOString()
    .slice(0, 10);
}
