import { ExcelReview } from "./excel-review";
import { checkOfficeExport, refreshOffice } from "./exchange";
import { wordDraft } from "./word";
import { useState } from "react";
import { current, event, decimal, type Event, type Doc } from "./core";
import {
  checkRecord,
  checksKey,
  sourcesKey,
  verifyLines,
  transcribeStatement,
  type Finding,
} from "./verification";
import { financialSources } from "./financial";
import { Viewer } from "./viewer";
import { hash, encode, bytes } from "./bytes";
import { download } from "./files";
import { openPdf } from "./pdf";
import { paper } from "./pilot";
import { save } from "./store";
import { binderKey } from "./accounts";

async function read(file: File) {
  if (file.size > 20000000) throw Error("Maximum PDF size is 20 MB.");
  const raw = new Uint8Array(await file.arrayBuffer()),
    data = encode(raw),
    pdf = await openPdf(data),
    pages: string[] = [];
  try {
    if (pdf.numPages > 100) throw Error("Maximum 100 pages per statement.");
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i),
        lines = new Map<number, { x: number; s: string }[]>();
      for (const c of (await page.getTextContent()).items) {
        if (!("str" in c)) continue;
        const y = Math.round(c.transform[5]);
        if (!lines.has(y)) lines.set(y, []);
        lines.get(y)!.push({ x: c.transform[4], s: c.str });
      }
      pages.push(
        [...lines]
          .sort(([a], [b]) => b - a)
          .map(([, parts]) =>
            parts
              .sort((a, b) => a.x - b.x)
              .map((v) => v.s)
              .join("")
              .trim(),
          )
          .join("\n"),
      );
    }
  } finally {
    await pdf.loadingTask.destroy();
  }
  return {
    pages,
    value: {
      data,
      hash: await hash(raw),
      name: file.name,
      supplier: "",
      invoice: "",
      date: "",
      currency: "AUD",
      cents: 0,
      gst: "",
      abn: "",
      engine: "Statement · PDF.js",
      annualPages: pages.length,
    },
  };
}
async function mark(doc: Doc, findings: Finding[]) {
  const { PDFDocument, rgb } = await import("pdf-lib"),
    pdf = await PDFDocument.load(bytes(doc.data));
  for (const page of new Set(findings.map((f) => f.page))) {
    const p = pdf.getPage(page - 1);
    p.drawRectangle({
      x: 0,
      y: 0,
      width: p.getWidth(),
      height: 22,
      color: rgb(0.7, 0.24, 0),
    });
    p.drawText(
      "OpenAudit | Review checks " +
        findings
          .map((f, i) => (f.page === page ? i + 1 : null))
          .filter(Boolean)
          .join(", ")
          .slice(0, 75),
      { x: 10, y: 7, size: 9, color: rgb(1, 1, 1) },
    );
  }
  await download("Statement-review.pdf", await pdf.save());
}
type Result = ReturnType<typeof verifyLines> & {
  doc: Doc;
  basis: string[];
  previous?: Event;
  transcription: string;
  tolerance: number;
  newDoc?: Event;
  base: Event[];
};
export function Verification({
  events,
  actor,
  disabled,
}: {
  events: Event[];
  actor: string;
  disabled: boolean;
}) {
  const [test, set] = useState<Result>(),
    [page, jump] = useState(1),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const sources = financialSources(events),
    { heads, docs } = current(events);
  const history = [...heads.values()]
    .filter((g) => g.length === 1 && checkRecord(g[0]))
    .flat();
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <details className="group">
      <summary>Statement verification · {history.length} saved checks</summary>
      <p>
        Check structured PDF text in signed AUD. Use one line per row. Totals
        list the items to add. Reference a subtotal with @ followed by its
        label. Amounts follow lead schedule signs.
      </p>
      <pre style={{ overflow: "auto" }}>
        {
          "Item | Inventory | 90 | 80 | 5\nNote | 5 | 91 | 80\nTotal | Assets | 90 | 80 | Inventory"
        }
      </pre>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          set(undefined);
          run(async () => {
            const source = sources.find((s) => s.id === f.get("source")),
              previous = history.find((e) => e.id === f.get("previous"));
            const { pages, value } = await read(f.get("statement") as File);
            const tolerance = Number(f.get("tolerance"));
            const transcription = String(f.get("transcription") || "").trim();
            const scan = verifyLines(
              transcription
                ? transcribeStatement(transcription, pages.length)
                : pages,
              source?.figures || [],
              checkRecord(previous)?.findings,
              tolerance,
            );
            const stored = docs.find(
              (d) => d.hash === value.hash && d.annualPages,
            );
            const newDoc = stored
              ? undefined
              : event(
                  events[0].eng,
                  { kind: "doc", value },
                  undefined,
                  [],
                  actor,
                );
            set({
              ...scan,
              transcription,
              basis: source?.basis || [],
              previous,
              doc: stored ?? { ...value, id: newDoc!.target },
              tolerance,
              newDoc,
              base: events,
            });
            jump(1);
          });
        }}
      >
        <label>
          Comparative source
          <select name="source">
            <option value="">Casting and note checks only</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Retest prior draft
          <select name="previous">
            <option value="">New verification</option>
            {history.map((v) => (
              <option key={v.id} value={v.id}>
                {v.payload.kind === "paper" && v.payload.title} ·{" "}
                {v.at.slice(0, 10)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Rounding tolerance in cents
          <input
            type="number"
            name="tolerance"
            min="0"
            max="100"
            required
            defaultValue="0"
          />
        </label>
        <label>
          Statement PDF
          <input
            name="statement"
            type="file"
            required
            accept="application/pdf"
          />
        </label>
        <details>
          <summary>Scans and other layouts</summary>
          <p>
            Transcribe the figures from the original PDF. Supplying rows
            replaces automatic text extraction for this test. Include the
            original page before each row, for example 2 | Note | 5 | 90 | 80.
            Check the full scope against the PDF and retain the transcription
            with the workpaper.
          </p>
          <label>
            Page-specific transcription
            <textarea name="transcription" maxLength={128000} />
          </label>
        </details>
        <button disabled={busy}>Check statement</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {test && (
        <>
          <p role="status">
            {test.count} rows · {test.findings.length} findings ·{" "}
            {test.cleared.length} no longer detected. Check scope, omissions and
            references manually.
          </p>
          {test.transcription && (
            <p role="status">
              Testing a manual transcription. Check every input against the
              source pages.
            </p>
          )}
          {test.omitted.length > 0 && (
            <p role="alert">
              Outside statement · {test.omitted.length} lead captions ·{" "}
              {test.omitted.slice(0, 20).join(", ")}
            </p>
          )}
          <div style={{ height: 340, display: "flex" }}>
            <Viewer
              key={test.doc.hash + page}
              doc={test.doc}
              initialPage={page}
            />
          </div>
          {test.findings.map((f, i) => (
            <div key={f.key}>
              <button className="doc" onClick={() => jump(f.page)}>
                #{i + 1} · Page {f.page} · {f.label} · {f.issue} · {f.observed}{" "}
                expected {f.expected}
              </button>
              <label>
                Response {i + 1}
                <input
                  maxLength={500}
                  value={f.resolution}
                  onChange={(e) =>
                    set({
                      ...test,
                      findings: test.findings.map((v) =>
                        v === f ? { ...v, resolution: e.target.value } : v,
                      ),
                    })
                  }
                />
              </label>
            </div>
          ))}
          {test.skipped.map((f) => (
            <p key={f.key} role="alert">
              Not retested · {f.label} · {f.issue}. Check source selection,
              omitted lines and references.
            </p>
          ))}
          {test.cleared.map((f) => (
            <p key={f.key}>
              Retest · {f.label} · {f.issue} · prior response{" "}
              {f.resolution || "None recorded"}
            </p>
          ))}
          <div className="oaTools">
            <button
              disabled={busy}
              onClick={() => run(() => mark(test.doc, test.findings))}
            >
              Export marked PDF
            </button>
            <button
              className="primary"
              disabled={disabled || busy}
              onClick={() =>
                run(async () => {
                  const {
                    previous,
                    doc,
                    basis,
                    findings,
                    count,
                    cleared,
                    tolerance,
                    newDoc,
                  } = test;
                  const payload = paper(
                    "Statement check · " + doc.name,
                    "Recheck casts, note references and selected signed lead figures. Tolerance " +
                      tolerance +
                      " cents. PDF SHA-256 " +
                      doc.hash,
                    "ASA 500",
                  );
                  payload.result = [
                    count +
                      " structured rows · " +
                      findings.length +
                      " findings · " +
                      test.skipped.length +
                      " previous checks outside scope",
                    test.transcription
                      ? "Manual transcription supplied. Refer to the saved check."
                      : "Extracted digital PDF text.",
                    "Lead captions outside scope · " +
                      test.omitted.length +
                      " · " +
                      test.omitted.slice(0, 20).join(", "),
                    ...test.skipped.map(
                      (f) => "Not retested · " + f.label + " · " + f.issue,
                    ),
                    ...findings.map(
                      (f) =>
                        "Page " +
                        f.page +
                        " · " +
                        f.label +
                        " · " +
                        f.issue +
                        " · " +
                        f.observed +
                        " expected " +
                        f.expected +
                        " · " +
                        (f.resolution || "Open"),
                    ),
                  ]
                    .join("\n")
                    .slice(0, 10000);
                  if (payload.result.length === 10000)
                    payload.result =
                      payload.result.slice(0, 9900) +
                      "\nSee the Statement checks sheet for the complete list.";
                  const v = event(
                    events[0].eng,
                    payload,
                    previous?.target,
                    previous ? [previous.id] : [],
                    actor,
                  );
                  v.extensions = {
                    [binderKey]: "Reporting",
                    [checksKey]: {
                      doc: doc.id,
                      hash: doc.hash,
                      tolerance,
                      count,
                      findings,
                      cleared,
                      skipped: test.skipped,
                      omitted: test.omitted,
                      ...(test.transcription
                        ? { transcription: test.transcription }
                        : {}),
                    },
                    ...(basis.length ? { [sourcesKey]: basis } : {}),
                  };
                  await save(newDoc ? [newDoc, v] : [v], test.base);
                  set(undefined);
                })
              }
            >
              Save verification draft
            </button>
          </div>
        </>
      )}
    </details>
  );
}
export function Trace({ events }: { events: Event[] }) {
  const [checking, setChecking] = useState(false);
  const [proof, setProof] = useState<{ events: Event[]; message: string }>();
  const sources = financialSources(events);
  return (
    <details className="group">
      <summary>
        Balance trail · {sources.length} reviewed{" "}
        {sources.length === 1 ? "schedule" : "schedules"}
      </summary>
      {sources.length > 0 && (
        <div className="oaTools">
          <button
            onClick={async () =>
              download("Linked balances.xlsx", await refreshOffice(events))
            }
          >
            Refresh Excel balances
          </button>
          <button
            onClick={async () =>
              download(
                "Schedule.docx",
                await wordDraft(
                  (para) => [
                    para(
                      "Draft · reviewed lead figures · synthetic AUD",
                      28,
                      true,
                    ),
                  ],
                  sources.flatMap((s) =>
                    s.figures.map((f) => ({
                      caption: f.caption,
                      source: s.name + " · " + s.basis.join(" / "),
                      current: decimal(BigInt(f.current)),
                      prior: decimal(BigInt(f.prior)),
                    })),
                  ),
                ),
              )
            }
          >
            Refresh Word schedule
          </button>
        </div>
      )}
      <p>
        Only current reviewed schedules and reviewed corrections are included.
        Positive amounts are debits. Revisit linked results when sources change.
      </p>
      <ExcelReview events={events} sources={sources} />
      <label>
        Validate balance workbook
        <input
          disabled={checking}
          type="file"
          accept=".xlsx"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            setProof(undefined);
            if (!file) return;
            try {
              setChecking(true);
              const v = await checkOfficeExport(file, events);
              setProof({
                events,
                message:
                  v.count +
                  " balance rows match the current reviewed sources. Workbook SHA-256 " +
                  v.digest,
              });
            } catch (err) {
              setProof({ events, message: String(err) });
            } finally {
              setChecking(false);
            }
          }}
        />
      </label>
      {proof && (
        <p role="status">
          {proof.events === events
            ? proof.message
            : "The workspace changed. Check the workbook again."}
        </p>
      )}
      {sources.map((s) => (
        <section key={s.id}>
          <h3>{s.name}</h3>
          <p>
            {s.hash}
            {"\n"}
            {s.reviews.map((v) => v.by + " · " + v.at).join("\n")}
          </p>
          <div
            className="ledger"
            role="region"
            aria-label="Reviewed balances"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  {[
                    "Account",
                    "Caption",
                    "Prior",
                    "Closing",
                    "Journal",
                    "Adjusted",
                    "Entry IDs",
                  ].map((v) => (
                    <th key={v}>{v}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.rows.map((r) => (
                  <tr key={r.account}>
                    <td>{r.account}</td>
                    <td>{r.caption}</td>
                    {[r.prior, r.original, r.change, r.closing].map((v, i) => (
                      <td key={i}>{v === null ? "—" : decimal(BigInt(v))}</td>
                    ))}
                    <td
                      style={{
                        whiteSpace: "normal",
                        overflowWrap: "anywhere",
                        minWidth: 125,
                      }}
                    >
                      {r.entries.join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </details>
  );
}
