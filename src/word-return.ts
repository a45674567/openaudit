import type { Event } from "./core.ts";
import {
  accountBasis,
  draftAccounts,
  readPreparation,
} from "./accounts-pack.ts";
import { hash } from "./bytes.ts";
import { parseWord, expectedWord } from "./word-content.ts";
import { readWordXml } from "./word-package.ts";
import { returned, type Difference } from "./returned.ts";

export async function checkWordReturn(
  events: Event[],
  baseline: File,
  file: File,
  actor: string,
) {
  if (!/\.docx$/i.test(file.name) || file.size > 12000000)
    throw Error("Choose a Word DOCX up to 12 MB.");
  const d = draftAccounts(
    events,
    await readPreparation(accountBasis(events), baseline),
  );
  const raw = await file.arrayBuffer();
  const actual = parseWord(await readWordXml(raw)),
    expected = expectedWord(d);
  const findings: Difference[] = [];
  let checks = 0;
  function layout(): never {
    throw Error(
      "Word layout changed. Keep all original paragraphs, tables, rows and columns. Check this draft manually.",
    );
  }
  function compare(
    cell: string,
    label: string,
    reference: string,
    observed: string,
  ) {
    checks++;
    const value = reference.replace(/\r\n?/g, "\n");
    if (value === observed) return;
    if (findings.length >= 500)
      throw Error(
        "More than 500 Word differences. Check the layout and baseline.",
      );
    findings.push({
      cell,
      check: "Word comparison",
      label,
      expected: value,
      observed,
      explanation: "",
    });
  }
  if (expected.length !== actual.length) layout();
  let table = 0,
    paragraph = 0;
  for (const [index, { label, value }] of expected.entries()) {
    const block = actual[index];
    if (typeof value === "string") {
      if (typeof block !== "string") layout();
      if (
        (label === "report" || index < 3) &&
        value.replace(/\r\n?/g, "\n") !== block
      )
        throw Error(
          "Different Word reporting revision, cover or preparer. Choose the corresponding original preparation file.",
        );
      compare("Word!P" + ++paragraph, label, value, block);
      continue;
    }
    if (typeof block === "string" || block.length !== value.length) layout();
    table++;
    value.forEach((row, i) => {
      if (row.length !== block[i].length) layout();
      row.forEach((v, j) => {
        const context = [label, i ? row[0] : "Header", value[0][j]].join(" · ");
        compare(
          "Word!T" + table + "R" + (i + 1) + "C" + (j + 1),
          context.slice(0, 400),
          v,
          block[i][j],
        );
      });
    });
  }
  const record = returned.parse({
    template: d.template,
    report: d.report,
    preparation: await hash(new Uint8Array(await baseline.arrayBuffer())),
    word: await hash(new Uint8Array(raw)),
    file: file.name,
    checkedBy: actor,
    checks,
    findings,
    cleared: [],
    previous: null,
    restart: false,
  });
  return { d, record, book: undefined };
}
