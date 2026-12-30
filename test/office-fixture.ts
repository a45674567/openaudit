// Generate two versions with the same lead but different reviewed journals.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Excel from "exceljs";
import { snapshot, restore } from "../src/archive.ts";
import { event, uuid } from "../src/core.ts";
import { financialSources } from "../src/financial.ts";
import { reviewWorkbook } from "../src/balance-review.ts";

const path = (name: string) => join(process.argv[2], name);
const log = await restore(
  new File([readFileSync(path("Inventory.audit"))], "Inventory.audit"),
);
const source = financialSources(log)[0];
const book = new Excel.Workbook();
await book.xlsx.load(await reviewWorkbook(log, source.id));
book.getWorksheet("Balance review")!.getCell("E3").value =
  "Recheck July dispatch.";
writeFileSync(
  path("Original.xlsx"),
  new Uint8Array(await book.xlsx.writeBuffer()),
);
book.getWorksheet("Linked balances")!.getCell("H3").value = "999.00";
writeFileSync(
  path("Edited.xlsx"),
  new Uint8Array(await book.xlsx.writeBuffer()),
);

const old = log.find((v) => v.payload.kind === "register")!;
if (old.payload.kind !== "register") throw Error();
const extra = {
  ...old.payload.items[0],
  id: uuid(),
  description: "Further inventory write-down",
  paper: null,
  amount: "500",
  lines: [
    { account: "1200", cents: "-500" },
    { account: "6000", cents: "500" },
  ],
};
const rev = event(
  old.eng,
  { ...old.payload, items: [...old.payload.items, extra] },
  old.target,
  [old.id],
  "Preparer",
);
log.push(
  rev,
  event(
    old.eng,
    {
      kind: "review",
      revision: rev.id,
      text: "Synthetic second adjustment reviewed.",
    },
    old.target,
    [],
    "Reviewer",
  ),
);
writeFileSync(path("Revised.audit"), await snapshot(log, true));
