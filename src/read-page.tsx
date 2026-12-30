import { useState, useEffect } from "react";
import type { Box, Doc } from "./core";
import { accessiblePage } from "./pdf";
import { percentBox, type Line } from "./page-text";

type Props = { doc: Doc; page: number; region?: Box; set?: (b?: Box) => void };
export function ReadPage(props: Props) {
  const [open, show] = useState(false);
  return (
    <details className="readPage" onToggle={(e) => show(e.currentTarget.open)}>
      <summary>Page text{props.set ? " and highlighting" : ""}</summary>
      {open && <Source key={props.doc.hash + ":" + props.page} {...props} />}
    </details>
  );
}

function Source({ doc, page, region, set }: Props) {
  const [lines, put] = useState<Line[]>(),
    [error, warn] = useState(""),
    [selected, pick] = useState(0),
    [announcement, say] = useState("");
  useEffect(() => {
    let live = true;
    accessiblePage(doc.data, page)
      .then((result) => {
        if (live) put(result);
      })
      .catch(() => {
        if (live) warn("Could not read page text. Inspect the original PDF.");
      });
    return () => {
      live = false;
    };
  }, [doc.data, page]);
  const offset = Math.floor(selected / 50) * 50;
  const chosen = lines?.[selected];
  return (
    <>
      <p>
        {doc.name} · Page {page}. Check the source before relying on the text or
        reading order.
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : !lines ? (
        <p role="status">Reading page…</p>
      ) : !lines.length ? (
        <p role="status">
          No embedded text on this page. Check the image or obtain an accessible
          copy.
        </p>
      ) : (
        <>
          <ol
            start={offset + 1}
            tabIndex={0}
            aria-label={"PDF text, page " + page}
          >
            {lines.slice(offset, offset + 50).map((line, i) => (
              <li key={i}>{line.text}</li>
            ))}
          </ol>
          {lines.length > 50 && (
            <div className="heading">
              <button
                type="button"
                disabled={!offset}
                onClick={() => pick(offset - 50)}
              >
                Previous lines
              </button>
              <span>
                {offset + 1}–{Math.min(offset + 50, lines.length)} of{" "}
                {lines.length}
              </span>
              <button
                type="button"
                disabled={offset + 50 >= lines.length}
                onClick={() => pick(offset + 50)}
              >
                Next lines
              </button>
            </div>
          )}
          {set && (
            <>
              <label>
                Source line
                <select
                  value={selected}
                  onChange={(e) => {
                    pick(Number(e.target.value));
                    say("");
                  }}
                >
                  {lines.slice(offset, offset + 50).map((line, i) => (
                    <option key={i} value={offset + i}>
                      {offset + i + 1}. {line.text.slice(0, 160)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={!chosen?.box}
                onClick={() => {
                  if (chosen?.box) {
                    set(chosen.box);
                    say(
                      "Highlighted line " +
                        (selected + 1) +
                        " on page " +
                        page +
                        ".",
                    );
                  }
                }}
              >
                Highlight line
              </button>
              {!chosen?.box && (
                <p>
                  No reliable coordinates for this line. Use manual coordinates.
                </p>
              )}
            </>
          )}
        </>
      )}
      {set && (
        <Coordinates
          page={page}
          region={region}
          apply={(box) => {
            set(box);
            say("Applied manual highlight to page " + page + ".");
          }}
        />
      )}
      <div role="status" className="oaAnnounce">
        {announcement}
      </div>
    </>
  );
}

function Coordinates({
  page,
  region,
  apply,
}: {
  page: number;
  region?: Box;
  apply: (b: Box) => void;
}) {
  const [error, warn] = useState("");
  useEffect(() => warn(""), [region]);
  const values =
    region?.page === page
      ? [region.x, region.y, region.w, region.h]
      : [0, 0, 0.25, 0.1];
  return (
    <details>
      <summary>Manual coordinates</summary>
      <p>
        Enter percentages from the top left of page {page}. Applying changes the
        current highlight.
      </p>
      <div className="rectFields">
        {["Left", "Top", "Width", "Height"].map((name, i) => (
          <label key={name + values[i]}>
            {name} (%)
            <input
              type="number"
              min="0"
              max="100"
              step="any"
              defaultValue={Number((values[i] * 100).toFixed(5))}
            />
          </label>
        ))}
        <button
          type="button"
          onClick={(e) => {
            const numbers = Array.from(
              e.currentTarget.parentElement!.querySelectorAll("input"),
              (i) => i.valueAsNumber,
            );
            try {
              apply(percentBox(page, numbers));
              warn("");
            } catch (err) {
              warn((err as Error).message);
            }
          }}
        >
          Apply highlight
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
