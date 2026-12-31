#!/usr/bin/env node
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createHash } from "node:crypto";
import Papa from "papaparse";
import { jobSchema, runCycle } from "../src/cycle-map.ts";
const read = (path, max) => {
  if (!path || !statSync(path).isFile() || statSync(path).size > max)
    throw Error("Missing or oversized input");
  return readFileSync(path);
};
try {
  const { values } = parseArgs({
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean" },
      job: { type: "string", short: "j" },
      input: { type: "string", short: "i" },
      output: { type: "string", short: "o" },
      due: { type: "boolean" },
    },
  });
  if (values.help)
    console.log(
      "Usage: node analytics/cycle.mjs -j JOB.json -i LISTING.csv -o NEW.json [--due]\n--job, --input, --output select local files. --due waits until the saved UTC date. No files are replaced.",
    );
  else if (values.version) console.log("openaudit-cycle 0.60.0");
  else {
    const job = jobSchema.parse(
      JSON.parse(read(values.job, 32000).toString("utf8")),
    );
    if (
      values.due &&
      (!job.rules.next ||
        job.rules.next > new Date().toISOString().slice(0, 10))
    )
      console.log("No scheduled run due.");
    else {
      if (!values.output) throw Error("Choose a new output file with --output");
      const raw = read(values.input, 10000000),
        csv = Papa.parse(raw.toString("utf8"), { skipEmptyLines: true });
      if (csv.errors.length) throw Error("Invalid CSV.");
      const analysis = runCycle(csv.data, job);
      const result = {
        analysis,
        hash: createHash("sha256").update(raw).digest("hex"),
        at: new Date().toISOString(),
      };
      writeFileSync(values.output, JSON.stringify(result, null, 2), {
        flag: "wx",
        mode: 0o600,
      });
      console.log(
        analysis.rows.length + " groups, " + analysis.flagged + " flagged.",
      );
    }
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
