import { readFileSync } from "node:fs";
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
// Reuse immutable files by digest across releases. The browser only activates
// the new worker after the complete offline set (including optional engines) exists.
import { createHash } from "node:crypto";
const digest = (data) => createHash("sha256").update(data).digest("hex");
const entries = assets
  .filter((name) => name !== "/sw.js")
  .map((name) => [
    name,
    digest(readFileSync(name === "/" ? "dist/index.html" : "dist" + name)),
  ]);
const version = digest(JSON.stringify(entries));
writeFileSync(
  "dist/sw.js",
  `
const entries=${JSON.stringify(entries)}
const cache="oa-v2-${version}"
const marker="/__offline_contents__"
async function install(){
 const dest=await caches.open(cache)
 const previous=(await caches.keys()).filter(n=>n.startsWith("oa-v2-")&&n!==cache).pop()
 const old=previous&&await caches.open(previous)
 const fingerprints=await (await old?.match(marker))?.json()||{}
 async function store([url,id]){
   const reuse=fingerprints[url]===id&&await old?.match(url)
   const response=reuse||await fetch(url,{cache:"no-cache"})
   if(!response.ok)throw Error("Offline resource unavailable")
   await dest.put(url,response)
 }
 const priority=([url])=>url==="/"||url==="/index.html"||/\\/index-.*\\.(js|css)$/.test(url)
 await Promise.all(entries.filter(priority).map(store))
 const remaining=entries.filter(e=>!priority(e))
 for(let i=0;i<remaining.length;i+=4)await Promise.all(remaining.slice(i,i+4).map(store))
 await dest.put(marker,new Response(JSON.stringify(Object.fromEntries(entries))))
}
self.oninstall=e=>e.waitUntil(install())
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("oa-")&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
const known=new Set(entries.map(([url])=>url))
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(e.request.method==="GET"&&url.origin===location.origin&&known.has(url.pathname)&&!url.search)
  e.respondWith(caches.open(cache).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))
}
`,
);
