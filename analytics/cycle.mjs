#!/usr/bin/env node
import {
  readFileSync,
  statSync,
  writeFileSync,
  linkSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { jobSchema } from "../src/cycle-map.ts";
import {
  runFiles,
  dueSlot,
  reviewDigest,
  restoreFollowUp,
} from "../src/cycle-run.ts";
const read = (path, max) => {
  if (!path || !statSync(path).isFile() || statSync(path).size > max)
    throw Error("Missing or oversized input");
  return readFileSync(path);
};

// A completed slot is immutable. Compare the complete output, including
// the analysis, before treating a second invocation as a successful replay.
function publishSlot(dir, name, data) {
  const final = join(dir, name),
    tmp = join(dir, "." + randomUUID() + ".tmp");
  writeFileSync(tmp, data, { flag: "wx", mode: 0o600 });
  try {
    linkSync(tmp, final);
    return true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (
      statSync(final).size !== data.length ||
      !readFileSync(final).equals(data)
    )
      throw Error(
        "A different result already exists for this scheduled date. Check the sources and retain both runs separately.",
      );
    return false;
  } finally {
    unlinkSync(tmp);
  }
}
try {
  const { values } = parseArgs({
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean" },
      job: { type: "string", short: "j" },
      input: { type: "string", short: "i" },
      second: { type: "string", short: "s" },
      output: { type: "string", short: "o" },
      due: { type: "boolean" },
      "check-follow-up": { type: "string" },
      expected: { type: "string" },
      "scheduled-dir": { type: "string" },
    },
  });
  if (values.help)
    console.log(`Usage: node analytics/cycle.mjs -j JOB.json -i LISTING.csv [-s SECOND.csv] (-o NEW.json [--due] | --scheduled-dir DIR | --check-follow-up NOTES.json --expected SHA256)
--check-follow-up replays every response against the original sources and saved fingerprint.
--job, --input and --second select local files. --output writes one new result.
--due skips runs before the saved UTC date. --scheduled-dir writes the latest due slot once in an existing directory. Cutoff and inputs stay fixed. No files are replaced.`);
  else if (values.version) console.log("openaudit-cycle 0.105.0");
  else {
    const job = jobSchema.parse(
      JSON.parse(read(values.job, 32000).toString("utf8")),
    );
    const dir = values["scheduled-dir"],
      responses = values["check-follow-up"];
    if (
      [dir, values.output, responses].filter(Boolean).length !== 1 ||
      (!values.output && values.due) ||
      !!responses !== !!values.expected
    )
      throw Error(
        "Choose --output with optional --due, --scheduled-dir, or --check-follow-up with --expected.",
      );
    const at = new Date().toISOString(),
      slot = dueSlot(job, at.slice(0, 10));
    if ((values.due || dir) && !slot) console.log("No scheduled run due.");
    else {
      const run = await runFiles(
        job,
        read(values.input, 10000000),
        values.second ? read(values.second, 10000000) : undefined,
      );
      if (responses) {
        const bytes = read(responses, 100000000);
        if (
          createHash("sha256").update(bytes).digest("hex") !== values.expected
        )
          throw Error(
            "The follow-up file differs from the workpaper fingerprint.",
          );
        const entries = restoreFollowUp(
          run,
          JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
        );
        if (entries.length !== run.queue.length)
          throw Error("Follow-up is incomplete.");
        console.log(
          entries.length +
            " responses, " +
            entries.filter((r) => r.status === "Escalated").length +
            " escalated. Run SHA-256 " +
            run.digest,
        );
      } else if (dir) {
        const name =
          "cycle-" + slot + "-" + (await reviewDigest(job)) + ".json";
        const fresh = publishSlot(
          dir,
          name,
          Buffer.from(JSON.stringify({ ...run, slot })),
        );
        console.log(fresh ? "Recorded " + name : "Already recorded " + name);
      } else
        writeFileSync(values.output, JSON.stringify({ ...run, at }, null, 2), {
          flag: "wx",
          mode: 0o600,
        });
      console.log(
        run.analysis.rows.length +
          " groups, " +
          run.analysis.flagged +
          " flagged.",
      );
    }
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
