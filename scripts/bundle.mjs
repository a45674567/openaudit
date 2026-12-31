import "./notices.mjs";
import { copyFileSync, writeFileSync, readdirSync, cpSync } from "node:fs";
for (const f of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
])
  copyFileSync("node_modules/" + f, "dist/" + f.split("/").pop());
cpSync("node_modules/pdfjs-dist/wasm", "dist/wasm", { recursive: true });
cpSync("node_modules/pdfjs-dist/standard_fonts", "dist/fonts", {
  recursive: true,
});
const assets = [
  "/",
  ...readdirSync("dist", { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.parentPath.replaceAll("\\", "/").slice(4) + "/" + e.name),
];
writeFileSync(
  "dist/sw.js",
  `
const cache='oa-${Date.now()}'
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(${JSON.stringify(assets)})))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('oa-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET' && new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))}
`,
);
