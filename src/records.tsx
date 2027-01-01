import { useLayoutEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { money, type Doc, type Event } from "./core";
import { browseList, focusAfterChange } from "./workspace";

const height = 52;
export function Invoices({
  docs,
  current,
  choose,
}: {
  docs: Doc[];
  current?: Doc;
  choose: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const large = docs.length > 120;
  const [top, move] = useState(0);
  const [visible, setVisible] = useState(32);
  const [focused, focus] = useState(-1);
  const selected = current ? docs.indexOf(current) : -1;
  const cursor = focused < 0 ? selected : focused;
  const start = large ? Math.max(0, Math.floor(top / height) - 8) : 0;
  const end = large ? Math.min(docs.length, start + visible + 16) : docs.length;
  useLayoutEffect(() => {
    if (!large) return;
    const host = ref.current!;
    const observer = new ResizeObserver(() =>
      setVisible(Math.ceil(host.clientHeight / height)),
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, [large]);
  useLayoutEffect(() => {
    if (!large || cursor < 0) return;
    const host = ref.current!;
    if (cursor * height < host.scrollTop) host.scrollTop = cursor * height;
    else if ((cursor + 1) * height > host.scrollTop + host.clientHeight)
      host.scrollTop = (cursor + 1) * height - host.clientHeight;
    move(host.scrollTop);
  }, [cursor, large]);
  useLayoutEffect(() => {
    if (large && focused >= 0)
      ref.current
        ?.querySelector<HTMLButtonElement>(
          'button[data-index="' + focused + '"]',
        )
        ?.focus({ preventScroll: true });
  }, [focused, large, start]);
  return (
    <div
      className="scroll"
      ref={ref}
      onScroll={large ? (e) => move(e.currentTarget.scrollTop) : undefined}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) focus(-1);
      }}
      onKeyDown={(e) => {
        if (!large) return browseList(e);
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const i = Number((e.target as HTMLElement).dataset.index);
        if (!Number.isInteger(i)) return;
        const next: Record<string, number> = {
          Home: 0,
          End: docs.length - 1,
          ArrowDown: Math.min(docs.length - 1, i + 1),
          ArrowUp: Math.max(0, i - 1),
        };
        if (Object.hasOwn(next, e.key)) {
          e.preventDefault();
          focus(next[e.key]);
        }
      }}
    >
      {large && <div aria-hidden style={{ height: start * height }} />}
      {docs.slice(start, end).map((d, j) => {
        const i = start + j;
        return (
          <button
            className="doc"
            key={d.id}
            aria-current={current === d}
            style={
              large
                ? {
                    height,
                    margin: 0,
                    overflow: "hidden",
                    boxSizing: "border-box",
                  }
                : undefined
            }
            data-index={i}
            tabIndex={
              (cursor >= start && cursor < end ? cursor : start) === i ? 0 : -1
            }
            onClick={(e) => {
              choose(d.id);
              if (!e.detail || innerWidth <= 830)
                focusAfterChange("main .detailPane");
            }}
          >
            <FileText />
            {d.name}
            <span className="grow" />
            {d.currency ? money(d.cents) : "Check total"}
          </button>
        );
      })}
      {large && (
        <div aria-hidden style={{ height: (docs.length - end) * height }} />
      )}
      {!current && "Import PDF invoices to begin."}
    </div>
  );
}

function HistoryItem({ entry, actor }: { entry: Event; actor?: string }) {
  const [open, toggle] = useState(false);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        {entry.payload.kind} · {entry.by}{" "}
        {actor && " (uploaded by " + actor + ")"} ·{" "}
        {new Date(entry.at).toLocaleString()}
      </summary>
      {open && (
        <pre>
          {JSON.stringify(entry, (k, v) => (k === "data" ? undefined : v), 2)}
        </pre>
      )}
    </details>
  );
}
export function History({
  events,
  receipts,
}: {
  events: Event[];
  receipts?: Map<string, string>;
}) {
  const [start, move] = useState(0);
  const end = Math.max(0, events.length - start);
  return (
    <>
      <h2>Audit history</h2>
      {events.length > 100 && (
        <div>
          <button disabled={start === 0} onClick={() => move(start - 100)}>
            Newer events
          </button>
          <span>
            {" "}
            {start + 1}–{Math.min(start + 100, events.length)} of{" "}
            {events.length}{" "}
          </span>
          <button disabled={end <= 100} onClick={() => move(start + 100)}>
            Older events
          </button>
        </div>
      )}
      {events
        .slice(Math.max(end - 100, 0), end)
        .reverse()
        .map((e) => (
          <HistoryItem key={e.id} entry={e} actor={receipts?.get(e.id)} />
        ))}
    </>
  );
}
