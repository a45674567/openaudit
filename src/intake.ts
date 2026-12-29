import { z } from "zod";
import type { Event } from "./core.ts";

export const requestTitle = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[^\r\n]+$/);
export const requestTitles = z
  .array(requestTitle)
  .min(1)
  .max(25)
  .refine(
    (titles) =>
      new Set(titles.map((t) => t.toLowerCase())).size === titles.length,
  );
export const requestList = z.strictObject({
  format: z.literal("org.openaudit.request-list/1"),
  titles: requestTitles,
});
export const declaration =
  "I confirm these synthetic files are my response to this request.";
export const receiptKey = "org.openaudit.request-receipt";
export const attachment = z.strictObject({
  name: requestTitle,
  hash: z.string().regex(/^[0-9a-f]{64}$/),
});
const receipt = z.strictObject({
  request: z.uuid(),
  submission: z.uuid(),
  recipient: requestTitle,
  title: requestTitle,
  submitted: z.iso.datetime(),
  received: z.iso.datetime(),
  receivedBy: requestTitle,
  files: z.array(attachment).min(1).max(10),
  acknowledgement: z
    .strictObject({ by: requestTitle, declaration: z.literal(declaration) })
    .optional(),
});
export type Receipt = z.infer<typeof receipt>;
export function checkReceipt(e: Event) {
  const v = receipt.parse(e.extensions?.[receiptKey]),
    p = e.payload;
  if (
    p.kind !== "doc" ||
    p.value.request !== v.request ||
    v.receivedBy !== e.by ||
    (v.acknowledgement && v.acknowledgement.by !== v.recipient) ||
    !v.files.some((f) => f.hash === p.value.hash && f.name === p.value.name) ||
    new Set(v.files.map((f) => f.hash)).size !== v.files.length
  )
    throw Error("Client receipt does not match this evidence.");
  return v;
}

// Run this over a complete history, never a single paginated sync response.
export function checkReceiptGroups(events: Event[]) {
  const groups = new Map<string, { record: string; remaining: Set<string> }>();
  for (const e of events) {
    if (e.extensions?.[receiptKey] === undefined) continue;
    const v = checkReceipt(e);
    const record = JSON.stringify(v);
    const group = groups.get(v.submission) ?? {
      record,
      remaining: new Set(v.files.map((f) => f.hash)),
    };
    if (
      e.payload.kind !== "doc" ||
      group.record !== record ||
      !group.remaining.delete(e.payload.value.hash)
    )
      throw Error("Conflicting client receipts.");
    groups.set(v.submission, group);
  }
  for (const group of groups.values())
    if (group.remaining.size) throw Error("Missing client attachment.");
}
