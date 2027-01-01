import { useEffect, useRef } from "react";
import {
  CircleCheck,
  CircleAlert,
  FileText,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { money, type Row, type Doc, type match } from "./core";
import { render } from "./pdf";

type Candidate = ReturnType<typeof match> & { d: Doc };

// PDF.js starts a worker per document. Render only one preview at a time,
// skipping candidates that left the strip while waiting for a worker.
let previews = Promise.resolve();
function Thumbnail({ doc }: { doc: Doc }) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const target = host.current;
    if (!target || doc.data.length > 3000000) return;
    let active = true;
    const timer = setTimeout(() => {
      previews = previews.then(async () => {
        if (!active) return;
        try {
          const { canvas } = await render(doc.data, doc.region?.page || 1, 88);
          if (active) target.replaceChildren(canvas);
        } catch {
          // Keep the file glyph if a preview cannot be rendered.
        }
      });
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [doc.data, doc.region?.page]);
  return (
    <span className="pageMini" aria-hidden="true">
      <FileText />
      <span ref={host} />
    </span>
  );
}

export function Filmstrip({
  ranked,
  current,
  choose,
}: {
  ranked: Candidate[];
  current: Candidate;
  choose: (id: string) => void;
}) {
  const index = ranked.indexOf(current);
  const start = Math.max(0, Math.min(index - 2, ranked.length - 5));
  if (ranked.length < 2) return null;
  return (
    <div className="filmstrip" role="group" aria-label="Suggested documents">
      <button
        aria-label="Previous suggestion"
        disabled={index <= 0}
        onClick={() => choose(ranked[index - 1].d.id)}
      >
        <ChevronLeft />
      </button>
      {ranked.slice(start, start + 5).map((c) => (
        <button
          key={c.d.id}
          title={c.d.name + " · " + c.score + "/100"}
          aria-label={"Preview " + c.d.name}
          aria-pressed={current === c}
          onClick={() => choose(c.d.id)}
        >
          <Thumbnail doc={c.d} />
          <span>{c.d.invoice || c.d.name}</span>
        </button>
      ))}
      <button
        aria-label="Next suggestion"
        disabled={index >= ranked.length - 1}
        onClick={() => choose(ranked[index + 1].d.id)}
      >
        <ChevronRight />
      </button>
    </div>
  );
}

export function Fields({ row, candidate }: { row: Row; candidate: Candidate }) {
  const { d, checks } = candidate;
  const fields = [
    [row.invoice, d.invoice],
    [
      row.currency + " " + money(row.cents),
      d.currency ? d.currency + " " + money(d.cents) : "",
    ],
    [row.supplier, d.supplier],
    [row.date, d.date],
    [row.description, d.supplier],
  ];
  return (
    <div className="matchFields">
      <h3>Invoice fields</h3>
      <dl>
        {[2, 0, 3, 1, 4].map((i) => {
          const [name, ok] = checks[i],
            [value, extracted] = fields[i];
          return (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {i === 4 ? value || "No description" : extracted || "Missing"}
                {!ok && (
                  <small>
                    {i === 4
                      ? "Supplier not found in description"
                      : "Listing · " + (value || "Missing")}
                  </small>
                )}
              </dd>
              {ok ? (
                <CircleCheck
                  role="img"
                  aria-label="Agrees"
                  className="agrees"
                />
              ) : (
                <CircleAlert
                  role="img"
                  aria-label="Check difference"
                  className="different"
                />
              )}
            </div>
          );
        })}
      </dl>
    </div>
  );
}
