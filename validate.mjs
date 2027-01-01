#!/usr/bin/env node
import { stat, readFile } from "node:fs/promises";
import { restore } from "./src/archive.ts";
import { priorComparison } from "./src/continuity.ts";
import { reconcile, readSchedule } from "./src/restatement.ts";
import { standards } from "./src/standards.ts";
import { parseArgs } from "node:util";
async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" },
        version: { type: "boolean" },
        comparatives: { type: "string" },
        standards: { type: "boolean" },
        json: { type: "boolean" },
      },
    });
  } catch (e) {
    console.error("openaudit-validate: " + e.message);
    return 2;
  }
  const { values, positionals } = args;
  if (values.help) {
    console.log(`Usage: openaudit-validate [OPTION]... FILE...
       openaudit-validate --comparatives SCHEDULE [--json] CURRENT.audit PRIOR.audit
Verify portable engagement structure, links and file fingerprints.
  --comparatives SCHEDULE  replay a local comparative adjustments JSON file
  --standards  check selected Australian audit documentation criteria
  --json       write one JSON object per file
  -h, --help   display this help and exit
  --version    display version and exit

Exit status is 0 for successful checks, 1 for invalid files or attention
items, and 2 for usage errors. Manual checks require auditor judgement.`);
    return 0;
  }
  if (values.version) {
    console.log("openaudit-validate 0.105.0");
    return 0;
  }
  if (values.comparatives !== undefined) {
    if (positionals.length !== 2 || !values.comparatives || values.standards) {
      console.error(
        "openaudit-validate: use --comparatives SCHEDULE CURRENT.audit PRIOR.audit",
      );
      return 2;
    }
    try {
      const file = async (name, limit = 200000000) => {
        if ((await stat(name)).size > limit)
          throw Error("File exceeds size limit.");
        return new File([await readFile(name)], name);
      };
      const events = await restore(await file(positionals[0]));
      const data = await priorComparison(events, await file(positionals[1]));
      const entries = await readSchedule(
        data,
        await file(values.comparatives, 10000000),
      );
      const result = reconcile(data, entries);
      if (values.json)
        console.log(JSON.stringify({ comparison: data, ...result }));
      else {
        const count = (n, label) => n + " " + label + (n === 1 ? "" : "s");
        console.log(
          [
            data.link,
            count(entries.length, "change"),
            count(result.openAccounts, "open account"),
            count(result.openStatements, "open statement line"),
          ].join(" · "),
        );
        console.log(
          "Verify the reporting entity, evidence and adjustments independently.",
        );
      }
      return result.open ? 1 : 0;
    } catch (e) {
      if (values.json)
        console.log(
          JSON.stringify({ error: "Unable to replay comparative adjustments" }),
        );
      else console.error("openaudit-validate: " + e.message);
      return 1;
    }
  }
  if (!positionals.length) {
    console.error("openaudit-validate: missing operand. Try --help.");
    return 2;
  }
  let status = 0;
  for (const path of positionals) {
    try {
      if ((await stat(path)).size > 200000000)
        throw Error("Package over 200 MB");
      const events = await restore(new File([await readFile(path)], path));
      const report = values.standards ? standards(events) : undefined;
      if (report?.attention) status = 1;
      if (values.json)
        console.log(
          JSON.stringify({
            path,
            integrity: true,
            events: events.length,
            standards: report,
          }),
        );
      else {
        console.log(path + " OK (" + events.length + " events)");
        if (report) {
          console.log(
            "Australian documentation checks " +
              report.criteriaVersion +
              " · " +
              report.attention +
              (report.attention === 1
                ? " needs attention · "
                : " need attention · ") +
              report.manual +
              " manual",
          );
          for (const c of report.checks)
            console.log(
              c.result +
                " · " +
                c.reference +
                " · " +
                c.detail +
                (c.revisions.length ? " [" + c.revisions.join(", ") + "]" : ""),
            );
          console.log(
            "Verify applicability and evidence independently. These checks cannot certify compliance.",
          );
        }
      }
    } catch (e) {
      status = 1;
      if (values.json)
        console.log(
          JSON.stringify({
            path,
            integrity: false,
            error: "Unable to validate file",
          }),
        );
      else console.error("openaudit-validate: " + path + ": " + e.message);
    }
  }
  return status;
}
process.exitCode = await main();
