import { useState } from "react";
import { current, type Doc, type Event, type Box } from "./core";
import type { Claims } from "./claims";
import type { Laws } from "./laws";
import { topics, suggest, type Finding } from "./contracts";
import { openPdf } from "./pdf";
import { retainedPdf } from "./retained";
import { Viewer } from "./viewer";

type Clause = { quote: string; paragraph: number; page: number; region?: Box };
function documentOf(e: Event): Doc {
  if (e.payload.kind !== "doc" || !e.payload.value.contractPages)
    throw Error("Select a retained agreement.");
  return { ...e.payload.value, id: e.target };
}
async function paragraphs(doc: Doc, progress: (s: string) => void) {
  const pdf = await openPdf(doc.data);
  const clauses: Clause[] = [],
    manual: number[] = [];
  try {
    for (let page = 1; page <= pdf.numPages; page++) {
      progress("Reading page " + page + " of " + pdf.numPages);
      const p = await pdf.getPage(page),
        vp = p.getViewport({ scale: 1 });
      let quote = "",
        n = 0,
        left = 1,
        top = 1,
        right = 0,
        bottom = 0,
        positioned = true,
        previous = 0;
      function flush() {
        if (!quote) return;
        if (clauses.length >= 10000)
          throw Error("Over 10,000 paragraphs. Split the synthetic agreement.");
        const region =
          positioned && right > left && bottom > top
            ? { page, x: left, y: top, w: right - left, h: bottom - top }
            : undefined;
        clauses.push({ quote, paragraph: ++n, page, region });
        quote = "";
        left = top = 1;
        right = bottom = 0;
        positioned = true;
      }
      for (const i of (await p.getTextContent()).items) {
        if (!("str" in i) || !i.str.trim()) continue;
        const [x, y] = vp.convertToViewportPoint(
          i.transform[4],
          i.transform[5],
        );
        if (
          quote &&
          (Math.abs(previous - y) > 1.45 * i.height ||
            (previous !== y && /^\d+[.)]\s/.test(i.str)) ||
            quote.length + i.str.length > 3900)
        )
          flush();
        quote += (quote ? " " : "") + i.str.trim();
        previous = y;
        if (
          vp.rotation ||
          i.transform[1] ||
          i.transform[2] ||
          i.height <= 0 ||
          i.width <= 0 ||
          x < 0 ||
          y < i.height ||
          x + i.width > vp.width ||
          y > vp.height
        )
          positioned = false;
        left = Math.min(left, x / vp.width);
        right = Math.max(right, (x + i.width) / vp.width);
        top = Math.min(top, (y - i.height) / vp.height);
        bottom = Math.max(bottom, y / vp.height);
      }
      flush();
      if (!n || vp.rotation) manual.push(page);
      p.cleanup();
    }
    return {
      clauses,
      coverage:
        pdf.numPages +
        " pages checked · " +
        clauses.length +
        " text paragraphs" +
        (manual.length
          ? " · Inspect manually (scan or rotation) on pages " +
            manual.join(", ")
          : ""),
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export function ContractList({
  list,
  events,
  remove,
}: {
  list?: Finding[];
  events: Event[];
  remove?: (i: number) => void;
}) {
  const [open, show] = useState<Finding>();
  if (!list?.length) return null;
  return (
    <section className="group">
      <h3>Confirmed contract findings</h3>
      {list.map((f, i) => {
        const source = events.find((e) => e.id === f.doc);
        if (!source) return <p key={i}>Missing contract revision</p>;
        const doc = documentOf(source);
        return (
          <div key={i}>
            <strong>{f.topic}</strong> · {doc.name} · page {f.region.page},
            paragraph {f.paragraph}
            <blockquote>{f.quote}</blockquote>
            <p>{f.reason}</p>
            <small>
              Linked to {f.kind} {f.link}
            </small>
            <button onClick={() => show(open === f ? undefined : f)}>
              {open === f ? "Hide paragraph" : "View source paragraph"}
            </button>
            {remove && (
              <button onClick={() => remove(i)}>Remove finding</button>
            )}
            {open === f && (
              <div className="replyPdf">
                <Viewer doc={doc} region={f.region} />
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
export function ContractReview({
  register,
  events,
  actor,
  attach,
  change,
  wait,
}: {
  register: Claims | Laws;
  events: Event[];
  actor: string;
  attach: (e: Event) => void;
  change: (v: Finding[] | undefined) => void;
  wait: (value: boolean) => void;
}) {
  const [source, setSource] = useState<Event>(),
    [clauses, setClauses] = useState<Clause[]>([]),
    [selected, pick] = useState<Clause>(),
    [region, mark] = useState<Box>(),
    [topic, classify] = useState<Finding["topic"]>(topics[0]),
    [reason, note] = useState(""),
    [link, target] = useState("register"),
    [message, report] = useState(""),
    [all, expand] = useState(false),
    [page, pageNo] = useState(1);
  const list = register.contracts ?? [];
  const sources = events.filter(
    (e) => e.payload.kind === "doc" && e.payload.value.contractPages,
  );
  function choose(c: Clause) {
    pick(c);
    mark(c.region);
    classify(suggest(c.quote)[0] ?? topics[0]);
    note("");
    target("register");
  }
  async function read(input: File | Event) {
    wait(true);
    report("Reading agreement…");
    pick(undefined);
    setSource(undefined);
    expand(false);
    pageNo(1);
    try {
      const e =
        input instanceof File
          ? await retainedPdf(
              input,
              events[0].eng,
              actor,
              sources,
              "contractPages",
            )
          : input;
      const { clauses, coverage } = await paragraphs(documentOf(e), report);
      setSource(e);
      setClauses(clauses);
      report(coverage);
      const hit = clauses.find((c) => suggest(c.quote).length);
      if (hit) choose(hit);
    } catch (err) {
      report(String(err));
    } finally {
      wait(false);
    }
  }
  function update(values: Finding[]) {
    change(values.length ? values : undefined);
  }
  function confirm() {
    if (
      !selected ||
      !region ||
      !source ||
      region.page !== selected.page ||
      !reason.trim() ||
      !selected.quote.trim()
    )
      return;
    const [kind, id] = link.split(":");
    if (!sources.some((e) => e.id === source.id)) attach(source);
    update([
      ...list,
      {
        doc: source.id,
        hash: documentOf(source).hash,
        quote: selected.quote.trim(),
        paragraph: selected.paragraph,
        region,
        reason: reason.trim(),
        topic,
        kind: kind as Finding["kind"],
        link: id ?? null,
      },
    ]);
    pick(undefined);
  }
  const visible = clauses.filter((c) => all || suggest(c.quote).length);
  const doc = source && documentOf(source);
  return (
    <section className="group contractReview">
      <h3>Document review</h3>
      <p>
        Use synthetic PDFs only. Suggestions are local keyword matches. Check
        the original wording and context before confirming. Save the register to
        retain confirmed findings.
      </p>
      <label>
        Contract or agreement
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void read(file);
          }}
        />
      </label>
      {sources.map((e) => (
        <button key={e.id} onClick={() => read(e)}>
          Review {documentOf(e).name}
        </button>
      ))}
      <p role="status">{message}</p>
      {doc && (
        <>
          <label>
            <input
              type="checkbox"
              checked={all}
              onChange={(e) => expand(e.target.checked)}
            />{" "}
            Show all text paragraphs
          </label>
          <div className="clauseList">
            {visible.map((c) => (
              <button
                key={c.page + "-" + c.paragraph}
                aria-pressed={
                  c.page === selected?.page &&
                  c.paragraph === selected.paragraph
                }
                onClick={() => choose(c)}
              >
                Page {c.page} · ¶{c.paragraph} ·{" "}
                {suggest(c.quote).join(" / ") || "Other"} —{" "}
                {c.quote.slice(0, 135)}
              </button>
            ))}
          </div>
          {!visible.length && (
            <p>
              No suggestions in this view. Review the full agreement manually.
            </p>
          )}
          <label>
            Manual page
            <input
              type="number"
              min={1}
              max={doc.contractPages}
              value={page}
              onChange={(e) => pageNo(Number(e.target.value))}
            />
          </label>
          <button
            disabled={
              !Number.isInteger(page) || page < 1 || page > doc.contractPages!
            }
            onClick={() => choose({ page, paragraph: 1, quote: "" })}
          >
            Mark a paragraph manually
          </button>
          {selected && (
            <>
              <div className="replyPdf">
                <Viewer
                  key={
                    source!.id + ":" + selected.page + ":" + selected.paragraph
                  }
                  doc={doc}
                  initialPage={selected.page}
                  region={region}
                  set={mark}
                />
              </div>
              <p>
                Check the highlight on page {selected.page}. Drag over the
                original paragraph to correct it. For scans, transcribe the text
                and mark the source.
              </p>
              <label>
                Paragraph number
                <input
                  type="number"
                  min={1}
                  value={selected.paragraph}
                  onChange={(e) =>
                    pick({ ...selected, paragraph: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Source quotation
                <textarea
                  value={selected.quote}
                  maxLength={4000}
                  onChange={(e) => pick({ ...selected, quote: e.target.value })}
                />
              </label>
              <label>
                Audit topic
                <select
                  value={topic}
                  onChange={(e) => classify(e.target.value as Finding["topic"])}
                >
                  {topics.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Link finding to
                <select value={link} onChange={(e) => target(e.target.value)}>
                  <option value="register">This register</option>
                  {register.kind === "claims"
                    ? register.matters.map((m) => (
                        <option key={m.id} value={"claim:" + m.id}>
                          Claim · {m.title}
                        </option>
                      ))
                    : register.obligations.map((o) => (
                        <option key={o.id} value={"obligation:" + o.id}>
                          Obligation · {o.law}
                        </option>
                      ))}
                  {[...current(events).heads.values()]
                    .filter((g) => g.length === 1)
                    .flat()
                    .map((e) => {
                      const p = e.payload;
                      return p.kind === "risk" || p.kind === "paper" ? (
                        <option key={e.id} value={p.kind + ":" + e.id}>
                          {p.kind === "risk"
                            ? "Risk · " + p.area
                            : "Workpaper · " + p.title}{" "}
                          · {e.id.slice(0, 8)}
                        </option>
                      ) : null;
                    })}
                </select>
              </label>
              <label>
                Audit relevance
                <textarea
                  value={reason}
                  maxLength={4000}
                  onChange={(e) => note(e.target.value)}
                />
              </label>
              <button
                className="primary"
                disabled={
                  list.length >= 100 ||
                  !Number.isSafeInteger(selected.paragraph) ||
                  selected.paragraph < 1 ||
                  !reason.trim() ||
                  !selected.quote.trim() ||
                  selected.quote.length > 4000 ||
                  region?.page !== selected.page
                }
                onClick={confirm}
              >
                Confirm finding
              </button>
              <button
                onClick={() => {
                  setClauses(
                    clauses.filter(
                      (c) =>
                        c.page !== selected.page ||
                        c.paragraph !== selected.paragraph,
                    ),
                  );
                  pick(undefined);
                }}
              >
                Dismiss suggestion
              </button>
            </>
          )}
        </>
      )}
      <ContractList
        list={list}
        events={events}
        remove={(i) => update(list.filter((_, j) => j !== i))}
      />
    </section>
  );
}
