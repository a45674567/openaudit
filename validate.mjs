#!/usr/bin/env node
import { stat, readFile } from "node:fs/promises";
import { restore } from "./src/archive.ts";
const args = process.argv.slice(2);
if (args.includes("--help"))
  console.log(
    "Usage: openaudit-validate [OPTION] FILE...\nVerify portable engagement structure, links and file fingerprints.\n  --help     display this help and exit\n  --version  display version and exit",
  );
else if (args.includes("--version")) console.log("openaudit-validate 0.24.0");
else if (!args.length) {
  console.error("openaudit-validate: missing operand. Try --help.");
  process.exitCode = 2;
} else
  for (const path of args) {
    try {
      if ((await stat(path)).size > 200000000)
        throw Error("Package over 200 MB");
      const events = await restore(new File([await readFile(path)], path));
      console.log(path + " OK (" + events.length + " events)");
    } catch (e) {
      console.error("openaudit-validate: " + path + ": " + e.message);
      process.exitCode = 1;
    }
  }
