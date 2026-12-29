#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createHash } from "node:crypto";
import { stat, readFile, writeFile } from "node:fs/promises";
import { schedule } from "./allocations.ts";
import { restore } from "../src/archive.ts";

async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" },
        version: { type: "boolean" },
        output: { type: "string", short: "o" },
        check: { type: "string" },
        template: { type: "boolean" },
      },
    });
  } catch {
    console.error("Invalid arguments. Try --help.");
    return 2;
  }
  const { values: v, positionals: p } = args;
  if (v.help) {
    console.log(`Usage: openaudit-allocate [OPTIONS] ENGAGEMENT.audit
Reconcile signed AUD invoice allocations for current matched transactions.
  --template        draft a JSON schedule
  --check FILE      check a completed JSON schedule
  -o, --output FILE create a new file instead of writing to stdout
  -h, --help        display this help and exit
  --version         display version and exit`);
    return 0;
  }
  if (v.version) {
    console.log("openaudit-allocate 1");
    return 0;
  }
  if (p.length !== 1 || Boolean(v.check) === Boolean(v.template)) {
    console.error(
      "Choose --template or --check FILE and one snapshot. Try --help.",
    );
    return 2;
  }
  try {
    if ((await stat(p[0])).size > 200000000) throw Error("Snapshot too large");
    const data = await readFile(p[0]);
    const events = await restore(new File([data], "input.audit"));
    let proposal;
    if (v.check) {
      if ((await stat(v.check)).size > 200000000)
        throw Error("Schedule too large");
      proposal = JSON.parse(await readFile(v.check, "utf8"));
    }
    const result =
      JSON.stringify(
        schedule(
          events,
          createHash("sha256").update(data).digest("hex"),
          proposal,
        ),
        null,
        2,
      ) + "\n";
    if (v.output)
      await writeFile(v.output, result, { flag: "wx", mode: 0o600 });
    else process.stdout.write(result);
    return 0;
  } catch (err) {
    console.error("Allocation check failed.", err.message.slice(0, 300));
    return 1;
  }
}
process.exitCode = await main();
