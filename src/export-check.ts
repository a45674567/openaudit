import { z } from "zod";
import { expectedWord, parseWord } from "./word-content.ts";
import JSZip from "jszip";
import Excel from "exceljs";
import { type Event } from "./core.ts";
import {
  accountBasis,
  draftAccounts,
  readPreparation,
  type AccountsDraft,
} from "./accounts-pack.ts";
import { compareAccounts } from "./accounts-check.ts";
import { hash } from "./bytes.ts";

// Only use with freshly generated output. This reader is intentionally specific
// to our Word layout. It never opens returned documents or follows links.
const names = [
  "Preparation.json",
  "facts.json",
  "Draft accounts.docx",
  "Draft accounts.xlsx",
] as const;
type DraftFiles = Record<(typeof names)[number], Uint8Array<ArrayBufferLike>>;
async function checkWord(d: AccountsDraft, bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const part = zip.file("word/document.xml");
  if (!part) throw Error("Word document is missing.");
  const blocks = parseWord(await part.async("string"));
  let index = 0;
  for (const { label, value } of expectedWord(d)) {
    const normal = (_key: string, v: unknown) =>
      typeof v === "string" ? v.replace(/\r\n?/g, "\n") : v;
    if (JSON.stringify(blocks[index++]) !== JSON.stringify(value, normal))
      throw Error(
        "Word export differs at " + label + ". Check the draft before sharing.",
      );
  }
  if (index !== blocks.length)
    throw Error("Unexpected Word content after the last note.");
}

export async function checkDraftFiles(
  events: Event[],
  draft: AccountsDraft,
  files: DraftFiles,
) {
  const preparation = await readPreparation(
    accountBasis(events),
    new File([Uint8Array.from(files["Preparation.json"])], "Preparation.json"),
  );
  const rebuilt = draftAccounts(events, preparation);
  const facts = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(files["facts.json"]),
  );
  const expected = JSON.stringify(draft);
  if (
    JSON.stringify(rebuilt) !== expected ||
    JSON.stringify(facts) !== expected
  )
    throw Error("Draft JSON does not match the current sources and wording.");
  await checkWord(rebuilt, files["Draft accounts.docx"]);
  const book = new Excel.Workbook();
  await book.xlsx.load(Uint8Array.from(files["Draft accounts.xlsx"]).buffer);
  const { checks, findings } = compareAccounts(rebuilt, book);
  if (findings.length)
    throw Error(
      "Excel export differs at " + findings[0].cell + " · " + findings[0].label,
    );
  // Check link columns directly as well. compareAccounts shares the workbook
  // builder with the exporter, so identical mapping errors could survive a diff.
  function cell(sheet: string, address: string, value: unknown) {
    const actual = book.getWorksheet(sheet)!.getCell(address).value;
    if ((actual ?? "") !== (value ?? ""))
      throw Error("Excel export differs at " + sheet + "!" + address);
  }
  for (const f of rebuilt.facts) cell("Statements", "D" + (f.line + 1), f.note);
  for (const n of rebuilt.notes) {
    const row = n.note + 1;
    cell("Notes", "A" + row, n.note);
    cell("Notes", "B" + row, n.caption);
    cell("Notes", "H" + row, n.policy);
    cell("Notes", "I" + row, n.text);
  }
  rebuilt.policies.forEach((p, i) => {
    cell("Policies", "A" + (i + 2), i + 1);
    cell("Policies", "B" + (i + 2), p.title);
    cell("Policies", "C" + (i + 2), p.text);
  });
  const digests: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(files))
    digests[name] = await hash(Uint8Array.from(bytes));
  return receiptSchema.parse({
    format: "OpenAudit draft checks 1",
    report: draft.report,
    lines: draft.facts.length,
    notes: draft.notes.length,
    policies: draft.policies.length,
    excelChecks: checks,
    files: digests,
    scope:
      "Synthetic draft at export. SHA-256 covers the listed files only. Check rendering, wording and disclosures independently.",
  });
}

const receiptSchema = z.strictObject({
  format: z.literal("OpenAudit draft checks 1"),
  report: z.uuid(),
  lines: z.int().positive(),
  notes: z.int().positive(),
  policies: z.literal(3),
  excelChecks: z.int().positive(),
  files: z.record(z.enum(names), z.string().regex(/^[0-9a-f]{64}$/)),
  scope: z.string().max(500),
});

// Only inspect the receipt and opaque bytes on return. A digest match is
// meaningful only if the original receipt has been retained independently.
export async function checkCopies(report: string, selection: File[]) {
  const receipt = "Draft checks.json";
  const files = new Map(selection.map((f) => [f.name, f]));
  if (
    selection.length !== names.length + 1 ||
    ![receipt, ...names].every((n) => files.has(n))
  )
    throw Error(
      "Select exactly Draft checks.json, Preparation.json, facts.json, Draft accounts.docx and Draft accounts.xlsx.",
    );
  const file = files.get(receipt)!;
  if (file.size > 8192)
    throw Error("Choose the original draft receipt up to 8 KB.");
  let value: unknown;
  try {
    value = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      ),
    );
  } catch {
    throw Error("Cannot read the draft receipt.");
  }
  const parsed = receiptSchema.safeParse(value);
  if (!parsed.success)
    throw Error("Choose a complete OpenAudit draft receipt.");
  if (parsed.data.report !== report)
    throw Error("This receipt belongs to a different reporting revision.");
  const changed: string[] = [];
  for (const name of names) {
    const selected = files.get(name)!;
    if (selected.size > 64000000)
      throw Error(name + " exceeds the 64 MB copy check limit.");
    if (
      (await hash(new Uint8Array(await selected.arrayBuffer()))) !==
      parsed.data.files[name]
    )
      changed.push(name);
  }
  return changed;
}
