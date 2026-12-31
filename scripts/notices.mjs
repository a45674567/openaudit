import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
const sections = [];
const packages = JSON.parse(readFileSync("package-lock.json")).packages;
for (const [path, pkg] of Object.entries(packages)) {
  if (!path || !existsSync(path)) continue;
  const name = path.split("node_modules/").pop();
  const notices = readdirSync(path, { withFileTypes: true }).filter(
    (f) =>
      f.isFile() && /^(license|notice|copyright|copying)(\.|$)/i.test(f.name),
  );
  // The 5.0.1 npm archive omits the upstream licence.
  // https://github.com/lddubeau/saxes/blob/v5.0.1/LICENSE
  if (name === "saxes" && !notices.length)
    notices.push(
      new URL("./notices/saxes-" + pkg.version + ".txt", import.meta.url),
    );
  sections.push(
    [
      name + " " + pkg.version + " (" + pkg.license + ")",
      "https://www.npmjs.com/package/" + name,
      ...notices.map((f) =>
        readFileSync(f instanceof URL ? f : path + "/" + f.name, "utf8"),
      ),
    ].join("\n"),
  );
}
writeFileSync(
  "dist/third-party.txt",
  sections.join("\n\n----------------------\n\n"),
);
