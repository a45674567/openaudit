import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";

for (const name of ["control", "prototype"]) {
  const dir = "dist/" + name;
  await mkdir(dir, { recursive: true });
  const result = await build({
    entryPoints: ["screen.jsx"],
    outdir: dir,
    bundle: true,
    jsx: "automatic",
    minify: true,
    write: false,
    plugins: [
      {
        name: "controls",
        setup(b) {
          b.onResolve({ filter: /^\.\/controls$/ }, () => ({
            path: resolve(name + ".jsx"),
          }));
        },
      },
    ],
  });
  let total = 0;
  for (const file of result.outputFiles) {
    const bytes = gzipSync(file.contents, { level: 9 }).length;
    console.log(name, file.path.split("/").pop(), file.contents.length, bytes);
    total += bytes;
    await writeFile(file.path, file.contents);
  }
  console.log(name, "gzip total", total);
  await writeFile(
    dir + "/index.html",
    `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'">
    <title>Risk register · Synthetic exercise</title>
    <link rel="stylesheet" href="screen.css"><div id="root"></div><script defer src="screen.js"></script></html>`,
  );
}
