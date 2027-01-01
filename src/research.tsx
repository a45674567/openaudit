import { pdfBatch } from "./pdf";
import { download } from "./files";
import { consult, triage, type Citation } from "./local-triage";
import { useEffect, useRef, useState } from "react";
import type { Doc } from "./core";
import { pageIndex } from "./page-index";
import { Viewer } from "./viewer";
type Hit = { page: number; doc: Doc; quote: string; score: number };
async function search(
  files: Doc[],
  question: string,
  pages: ReturnType<typeof pageIndex>,
  signal: AbortSignal,
) {
  const terms = [
    ...new Set(
      question
        .toLowerCase()
        .split(/[^a-z0-9.-]+/)
        .filter((t) => t.length > 1),
    ),
  ];
  const hits: Hit[] = [];
  if (!terms.length) throw Error("Enter search terms");
  const parser = pdfBatch();
  try {
    for (const doc of files) {
      if (signal.aborted) return [];
      let page = 0;
      for await (let text of pages(doc, signal, parser)) {
        page++;
        if (!text && page === 1)
          text = [doc.supplier, doc.invoice, doc.date, doc.abn, doc.gst].join(
            " ",
          );
        const lower = text.toLowerCase();
        const matches = terms
          .map((t) => lower.indexOf(t))
          .filter((i) => i >= 0);
        if (matches.length) {
          const start = Math.max(0, Math.min(...matches) - 120);
          hits.push({
            doc,
            page,
            score: matches.length,
            quote: text.slice(start, start + 700),
          });
        }
      }
      if (hits.length > 30) {
        hits.sort((a, b) => b.score - a.score);
        hits.length = 30;
      }
    }
  } finally {
    parser.close();
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 30);
}
export function Research({ docs }: { docs: Doc[] }) {
  const [pages] = useState(() => pageIndex());
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  const [hits, H] = useState<Hit[]>([]),
    [error, E] = useState(""),
    [question, Q] = useState(""),
    [answer, A] = useState<Citation[]>(),
    [suggestion, suggest] = useState<{
      type: string;
      excerpt: string;
      index: number;
    }>(),
    [selected, S] = useState<Hit>(),
    [busy, B] = useState(false);
  if (selected)
    return (
      <div className="research">
        <button onClick={() => S(undefined)}>Back to research</button>
        <Viewer doc={selected.doc} initialPage={selected.page} />
      </div>
    );
  return (
    <>
      <h2>Evidence research</h2>
      <p>
        Search PDF text and extracted fields on this device. Open a result to
        check its page.
      </p>
      <form
        className="group"
        onSubmit={async (f) => {
          f.preventDefault();
          const fields = new FormData(f.currentTarget),
            query = String(fields.get("q"));
          try {
            B(true);
            E("");
            A(undefined);
            H([]);
            suggest(undefined);
            Q(query);
            const controller = new AbortController();
            job.current = controller;
            const results = await search(
              fields.get("doc")
                ? docs.filter((d) => d.id === fields.get("doc"))
                : docs,
              query,
              pages,
              controller.signal,
            );
            if (controller.signal.aborted) return;
            H(results);
            if (!results.length) E("No matching passages.");
          } catch (e) {
            E(String(e));
          } finally {
            job.current = null;
            B(false);
          }
        }}
      >
        <label>
          Sources
          <select name="doc">
            <option value="">All engagement PDFs</option>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Keywords or question
          <input name="q" required maxLength={500} />
        </label>
        <button className="primary" disabled={busy}>
          Search evidence
        </button>
      </form>
      {busy && job.current && (
        <button onClick={() => job.current?.abort()}>Cancel search</button>
      )}
      {busy && <p role="status">Working locally…</p>}
      {error && <p role="alert">{error}</p>}
      {hits.length > 0 && (
        <>
          <h3>{question}</h3>
          <details>
            <summary>Optional local model</summary>
            <p>
              Use an already loaded offline Ollama model. Asking a question
              sends the search text and up to five passages to 127.0.0.1:11434.
              Verify the service and disable cloud models first. Responses are
              unverified and cannot change evidence or conclusions.
            </p>
            <form
              onSubmit={async (f) => {
                f.preventDefault();
                const model = String(
                  new FormData(f.currentTarget).get("model"),
                ).trim();
                const action = (f.nativeEvent as SubmitEvent).submitter;
                const index = Number(
                  new FormData(f.currentTarget).get("excerpt"),
                );
                const focus =
                  new FormData(f.currentTarget).get("focus") === "disclosure"
                    ? "disclosure"
                    : "question";
                try {
                  B(true);
                  E("");
                  A(undefined);
                  suggest(undefined);
                  if (action?.getAttribute("name") === "classify") {
                    suggest({
                      ...(await triage(model, hits[index].quote)),
                      index,
                    });
                    return;
                  }
                  A(
                    await consult(
                      model,
                      question,
                      hits.slice(0, 5).map((h) => h.quote),
                      focus,
                    ),
                  );
                } catch (e) {
                  E(String(e));
                } finally {
                  B(false);
                }
              }}
            >
              <label>
                Loaded model name
                <input
                  required
                  disabled={busy}
                  onChange={() => {
                    A(undefined);
                    suggest(undefined);
                  }}
                  name="model"
                  placeholder="model:tag"
                />
              </label>
              <label>
                Review focus
                <select
                  name="focus"
                  disabled={busy}
                  onChange={() => A(undefined)}
                >
                  <option value="question">Evidence question</option>
                  <option value="disclosure">Disclosure follow-up</option>
                </select>
              </label>
              <button disabled={busy}>Ask local model</button>
              <h4>Document triage</h4>
              <p>
                Use a model already loaded on this machine. Send only the
                selected passage. Check the suggestion and source yourself. This
                action cannot file or change evidence.
              </p>
              <label>
                Passage to classify
                <select
                  name="excerpt"
                  disabled={busy}
                  onChange={() => suggest(undefined)}
                >
                  {hits.map((h, i) => (
                    <option value={i} key={i}>
                      [{i + 1}] {h.doc.name} · page {h.page}
                    </option>
                  ))}
                </select>
              </label>
              <button disabled={busy} name="classify">
                Suggest document type
              </button>
              {suggestion && (
                <p role="status">
                  Unverified suggestion · {suggestion.type} [
                  {suggestion.index + 1}] · “{suggestion.excerpt}”
                </p>
              )}
            </form>
          </details>
          {answer && (
            <section className="group">
              <strong>Unverified model response</strong>
              <p>
                Check each quotation and interpretation against its page. A
                matching passage cannot establish the accuracy of the note.
              </p>
              {!answer.length && (
                <p role="status">
                  Insufficient support. Inspect the sources directly.
                </p>
              )}
              {answer.map(({ note, source, excerpt }, i) => {
                const h = hits[source - 1];
                return (
                  <section key={i}>
                    <p>{note}</p>
                    <blockquote>“{excerpt}”</blockquote>
                    <button onClick={() => S(h)}>
                      Open source [{source}] · {h.doc.name} · Page {h.page}
                    </button>
                  </section>
                );
              })}
            </section>
          )}
          <button
            disabled={busy}
            onClick={async () => {
              B(true);
              try {
                const Excel = (await import("exceljs")).default;
                const b = new Excel.Workbook();
                const sheet = b.addWorksheet("Unverified research");
                sheet.addRow(["Question", question]);
                sheet.addRow([
                  "Synthetic only",
                  "Verify against the original page. No approval or conclusion.",
                ]);
                sheet.addRow([
                  "Reference",
                  "Source",
                  "Page",
                  "Search passage",
                  "Unverified suggestion",
                  "Quoted text",
                  "Reviewer follow-up",
                ]);
                for (const [index, h] of hits.entries()) {
                  const notes =
                    answer?.filter((c) => c.source === index + 1) ?? [];
                  for (const c of notes.length ? notes : [undefined])
                    sheet.addRow([
                      index + 1,
                      h.doc.name,
                      h.page,
                      h.quote,
                      c?.note ?? "",
                      c?.excerpt ?? "",
                      "",
                    ]);
                }
                sheet.columns.forEach((c, i) => {
                  c.width = [20, 38, 10, 60, 48, 40, 38][i];
                  c.alignment = { wrapText: true, vertical: "top" };
                });
                sheet.getRow(3).font = { bold: true };
                sheet.views = [{ state: "frozen", ySplit: 3 }];
                await download(
                  "Research.xlsx",
                  new Uint8Array(await b.xlsx.writeBuffer()),
                );
              } catch (e) {
                E(String(e));
              } finally {
                B(false);
              }
            }}
          >
            Export research worksheet
          </button>
          {hits.map((h, i) => (
            <section className="group" key={h.doc.id + h.page}>
              <button className="doc" onClick={() => S(h)}>
                [{i + 1}] {h.doc.name} · Page {h.page}
              </button>
              <p>{h.quote}</p>
            </section>
          ))}
        </>
      )}
    </>
  );
}
