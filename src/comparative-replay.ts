import { priorComparison, type Comparison } from "./continuity.ts";
import {
  saveSchedule,
  readSchedule,
  reconcile,
  type Change,
} from "./restatement.ts";
import {
  comparativeReview,
  replayReceipt,
  type ComparativeReview,
} from "./comparative-review.ts";
import { hash } from "./bytes.ts";
import type { Event } from "./core.ts";

export async function recordCheck(
  data: Comparison,
  entries: Change[],
  actor: string,
  previous: string | null = null,
) {
  if (reconcile(data, entries).open)
    throw Error("Resolve open account and statement differences first.");
  const canonical = await saveSchedule(data, entries);
  const { current, prior, snapshot, comparison } = JSON.parse(canonical);
  return comparativeReview.parse({
    report: current,
    prior,
    snapshot,
    comparison,
    schedule: await hash(new TextEncoder().encode(canonical)),
    changes: entries.length,
    checkedBy: actor,
    previous,
  });
}

export async function replayCheck(
  events: Event[],
  prior: File,
  file: File,
  record: ComparativeReview,
) {
  const data = await priorComparison(events, prior);
  const entries = await readSchedule(data, file);
  const replay = await recordCheck(data, entries, record.checkedBy);
  const result = replayReceipt(replay);
  if (JSON.stringify(result) !== JSON.stringify(replayReceipt(record)))
    throw Error(
      "The files do not match this workpaper. Check the schedule and prior snapshot.",
    );
  return { receipt: result, data, entries };
}
