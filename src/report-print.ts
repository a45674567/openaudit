import { money } from "./core.ts";
import {
  reportSections,
  statements,
  type Report,
  type Figure,
} from "./reporting.ts";

const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function draftFile(
  p: Report,
  figures: Figure[],
  entity: string,
  revision: string,
  status: string,
) {
  const { lines, checks, complete } = statements(p, figures);
  if (
    !p.ready ||
    !complete ||
    checks.some((c) => c.current || c.prior) ||
    !["Reviewed", "Awaiting review"].includes(status)
  )
    throw Error("Reassess this draft before exporting.");
  const name = escape(entity),
    warning = "Draft · Synthetic data · Unsigned · Do not issue";
  const html = `<!doctype html><html lang="en-AU"><meta charset="utf-8">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Draft report · ${name}</title>
 <style>
 body{font:15px/1.5 system-ui,sans-serif;max-width:780px;margin:3em auto;padding:0 1em;color:#1c2938;overflow-wrap:anywhere}
 h1{font:700 2em Georgia,serif} h3{font-size:1em;break-after:avoid} h2{font-size:1.15em;margin:1.4em 0 .4em;break-after:avoid}
 small,footer{color:#465b70} header{color:#86400d;border-block:1px solid;padding:.6em 0;font-weight:700}
 table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums} th,td{text-align:right;padding:.45em;border-bottom:1px solid #d8dfe9}
 th:first-child,td:first-child{text-align:left}th{color:#164e80} p{white-space:pre-wrap}tr{break-inside:avoid}
 main,section{margin-bottom:2em} @page{size:A4;margin:19mm 18mm;@top-left{content:"OpenAudit  /  SYNTHETIC DRAFT";font:700 8pt system-ui;color:#86400d}@top-right{content:counter(page) " / " counter(pages);font:9pt system-ui}}
 @media print{body{margin:0;font:9.5pt/1.35 system-ui,sans-serif}section{break-before:page}
 h2{margin:.95em 0 .2em}p{margin:.5em 0}th,td{padding:.26em}footer{font-size:8pt;margin-top:1.2em}header{padding:.4em 0}}
 </style><header>${warning}</header><main><h1>Independent auditor’s report</h1>
 <small>${name} · Proposed date ${escape(p.reportDate ?? "")}</small>
 <p>To ${escape(p.recipient)}</p>
 ${reportSections(p, entity)
   .map(
     ([k, v, sub]) =>
       (sub ? `<h3>${escape(k)}</h3>` : `<h2>${escape(k)}</h2>`) +
       `<p>${escape(v)}</p>`,
   )
   .join("")}
 <footer>Illustrative sections for review only · Additional applicable requirements and complete notes must be assessed separately.</footer></main>
 <section><h1>${name}</h1><p>Statement extracts · Period ended ${escape(p.periodEnd ?? "")} · AUD</p>
 ${[...new Set(lines.map((l) => l.statement))]
   .map(
     (s) =>
       `<h2>${escape(s)}</h2><table><thead><tr><th>Caption</th><th>Current</th><th>Prior</th></tr></thead><tbody>${lines
         .filter((l) => l.statement === s)
         .map(
           (l) =>
             `<tr>${[escape(l.label), money(l.current), money(l.prior)].map((value) => `<td>${l.total ? "<strong>" + value + "</strong>" : value}</td>`).join("")}</tr>`,
         )
         .join("")}</tbody></table>`,
   )
   .join("")}</section>
 <footer>${warning} · ${escape(status)} revision ${escape(revision)}</footer></html>`;
  return new TextEncoder().encode(html);
}
