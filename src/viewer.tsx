import { useEffect, useState, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Scan,
  FileText,
} from "lucide-react";
import { type Box, type Doc } from "./core";
import { ReadPage } from "./read-page";
import { paint, pdfTask } from "./pdf";
export function Viewer({
  doc,
  region,
  set,
  initialPage,
  picker,
}: {
  doc: Doc;
  region?: Box;
  set?: (b?: Box) => void;
  initialPage?: number;
  picker?: React.ReactNode;
}) {
  const [page, P] = useState(initialPage || region?.page || 1),
    [count, C] = useState(1),
    [scale, S] = useState(100),
    [err, E] = useState("");
  const [bookmark, mark] = useState<number>();
  const host = useRef<HTMLDivElement>(null),
    start = useRef<number[]>([]);
  const task = useRef<ReturnType<typeof pdfTask> | null>(null);
  useEffect(() => {
    const load = pdfTask(doc.data);
    task.current = load;
    return () => {
      task.current = null;
      void load.destroy().catch(() => {});
    };
  }, [doc.data]);
  useEffect(() => {
    const controller = new AbortController();
    let valid = true;
    E("");
    host.current!.replaceChildren();
    const load = task.current!;
    load.promise
      .then((pdf) => paint(pdf, page, 1200, controller.signal))
      .then(({ canvas, count }) => {
        if (valid) {
          canvas.setAttribute("role", "img");
          canvas.setAttribute(
            "aria-label",
            doc.name +
              ", page " +
              page +
              " of " +
              count +
              ". Expand Page text for embedded text.",
          );
          host.current!.replaceChildren(canvas);
          C(count);
          // Resolve only the neighbour's page metadata, never a second full canvas.
          if (page < count)
            void load.promise
              .then((pdf) => pdf.getPage(page + 1))
              .catch(() => {});
        }
      })
      .catch((e) => {
        if (valid) E(String(e));
      });
    return () => {
      valid = false;
      controller.abort();
    };
  }, [page, doc.data, doc.name]);
  // Scroll only the PDF. Keep keyboard focus and the controls in place.
  function locate(box?: Box) {
    set?.(box);
    if (!box) return;
    requestAnimationFrame(() => {
      const paper = host.current?.closest<HTMLElement>(".paper");
      const mark = paper?.querySelector("mark");
      if (!paper || !mark) return;
      const target = mark.getBoundingClientRect();
      const frame = paper.getBoundingClientRect();
      paper.scrollBy(
        target.left - frame.left + (target.width - paper.clientWidth) / 2,
        target.top - frame.top + (target.height - paper.clientHeight) / 2,
      );
    });
  }
  function point(e: React.PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect(),
      unit = (n: number) => Math.min(1, Math.max(n, 0));
    return [
      unit((e.clientX - r.x) / r.width),
      unit((e.clientY - r.y) / r.height),
    ];
  }
  return (
    <>
      <div
        className="tools"
        role="group"
        aria-label={"PDF controls for " + doc.name}
      >
        <FileText size={17} />
        {picker ?? (
          <>
            <strong>{doc.name}</strong>
            <div className="grow" />
          </>
        )}
        <button
          aria-label="Previous page"
          disabled={page === 1}
          onClick={() => P(page - 1)}
        >
          <ChevronLeft />
        </button>
        <span role="status" aria-atomic="true">
          <span className="oaAnnounce">{`Page ${page} of ${count}`}</span>
          <span aria-hidden="true">
            {page} / {count}
          </span>
        </span>
        <button
          aria-label="Next page"
          disabled={page >= count}
          onClick={() => P(page + 1)}
        >
          <ChevronRight />
        </button>
        {!set && (
          <>
            <button
              title="Bookmark this page until closing the viewer"
              aria-label="Bookmark page"
              onClick={() => mark(page)}
            >
              ☆
            </button>
            {bookmark && (
              <button
                aria-label="Return to bookmark"
                onClick={() => P(bookmark)}
              >
                ★ {bookmark}
              </button>
            )}
          </>
        )}
        <i />
        <button
          aria-label="Zoom out"
          onClick={() => S(Math.max(50, scale - 25))}
        >
          <Minus />
        </button>
        <button title="Reset zoom" onClick={() => S(100)}>
          {scale}%
        </button>
        <button
          aria-label="Zoom in"
          onClick={() => S(Math.min(300, scale + 25))}
        >
          <Plus />
        </button>
      </div>
      <div
        className="paper"
        tabIndex={0}
        role="region"
        aria-label={"PDF page " + page + ", " + doc.name}
      >
        {err && <p role="alert">{err}</p>}
        <div
          style={{
            width: scale + "%",
            maxWidth: scale * 5.6,
            position: "relative",
            margin: "auto",
            touchAction: set ? "none" : "auto",
            cursor: set ? "crosshair" : "auto",
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = point(e);
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const [a, b] = start.current,
              [x, y] = point(e),
              w = Math.abs(a - x),
              h = Math.abs(b - y);
            if (w * h > 0.00001)
              set?.({ x: Math.min(a, x), y: Math.min(b, y), w, h, page });
          }}
        >
          <div ref={host} />
          {region?.page === page && (
            <mark
              style={{
                left: region.x * 100 + "%",
                top: region.y * 100 + "%",
                width: region.w * 100 + "%",
                height: region.h * 100 + "%",
              }}
            />
          )}
        </div>
      </div>
      <ReadPage {...{ page, doc, region }} set={set ? locate : undefined} />
      <div className="hint">
        <Scan size={15} />
        {region
          ? "Highlighted on page " + region.page
          : set
            ? "Drag or select a line in Page text"
            : "Source document"}
        <span className="grow" />
        {region && set && (
          <button type="button" onClick={() => set?.()}>
            Clear
          </button>
        )}
      </div>
    </>
  );
}
