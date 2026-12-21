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
  sections.push(
    [
      name + " " + pkg.version + " (" + pkg.license + ")",
      "https://www.npmjs.com/package/" + name,
      ...notices.map((f) => readFileSync(path + "/" + f.name, "utf8")),
    ].join("\n"),
  );
}
writeFileSync(
  "dist/third-party.txt",
  sections.join("\n\n----------------------\n\n"),
);
