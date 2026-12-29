import { useRef, useState, type ComponentType } from "react";
import type { Event } from "./core";
import { readiness } from "./audit";
import { Sign, type Props } from "./engagement";
import { identity } from "./quality";
import type { Services, Procedures } from "./procedures";
import type { Governance } from "./governance";
import type { Claims } from "./claims";
import type { Laws } from "./laws";
export type Desk = Props & {
  canPrepare: boolean;
  canReview: boolean;
  open: (v: "Representations" | "Workpapers" | "Reporting") => void;
};
export function Choice<T extends string>({
  name,
  label,
  values,
  value,
  onChange,
}: {
  name: string;
  label: string;
  values: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <label>
      {label}
      <select
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {values.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  );
}
export function AssessmentDesk<
  T extends Claims | Laws | Governance | Services | Procedures,
>({
  desk,
  kind,
  title,
  standard,
  startLabel,
  reviseLabel,
  description,
  initial,
  Editor,
  Details,
}: {
  desk: Desk;
  kind: T["kind"];
  title: string;
  standard: string;
  startLabel: string;
  reviseLabel: string;
  description: string;
  initial: () => T;
  Editor: ComponentType<{
    desk: Desk;
    stop: () => void;
    base: T;
    parents: string[];
  }>;
  Details: ComponentType<{ p: T; events: Event[]; revision: string }>;
}) {
  const { events, actor, open, canPrepare, canReview } = desk;
  const audit = readiness(events),
    { closing, reporting } = audit;
  const { versions, status } = audit[kind];
  function matches(p: Event["payload"]): p is T {
    return p.kind === kind;
  }
  const [draft, edit] = useState<{ base: T; parents: string[] }>(),
    [expanded, expand] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const history = events.filter(
    (v) => matches(v.payload) && !versions.includes(v),
  );
  function start(base: T) {
    edit({ base, parents: versions.map((v) => v.id) });
    top.current?.scrollIntoView();
  }
  function prepare() {
    const p = initial(),
      report =
        reporting.group.length === 1 ? reporting.group[0].payload : undefined,
      c = closing.status === "Reviewed" ? closing.group[0].payload : undefined;
    if (report?.kind === "report") {
      p.periodEnd = report.periodEnd;
      p.reportDate = report.reportDate;
    }
    if (c?.kind === "closing") {
      p.periodEnd = c.periodEnd;
      p.reportDate = c.report;
    }

    start(p);
  }
  return (
    <div className={"quality assessment " + kind} ref={top}>
      <div className="heading">
        <h2>{title}</h2>
        <b className="riskStatus">{draft ? "Editing" : status}</b>
      </div>
      {draft ? (
        <Editor
          desk={desk}
          {...draft}
          stop={() => {
            edit(undefined);
            top.current?.scrollIntoView();
          }}
        />
      ) : (
        <>
          {!versions.length && (
            <section className="group">
              <h3>
                {title} · {standard}
              </h3>
              <p>
                {description} Saving an assessment requires independent review
                before completion. Do not enter privileged material or
                restricted communications. Internal notes are shared with the
                audit team and included in exports.
              </p>
              <div className="qActions">
                {canPrepare && (
                  <button className="primary" onClick={prepare}>
                    {startLabel}
                  </button>
                )}
                {(["Workpapers", "Representations", "Reporting"] as const).map(
                  (v) => (
                    <button key={v} onClick={() => open(v)}>
                      {v}
                    </button>
                  ),
                )}
              </div>
            </section>
          )}
          {status === "Conflict" && (
            <p>
              Compare both versions, choose a starting point and explain how the
              records and evidence were reconciled.
            </p>
          )}
          {["Reassess", "Pending source review"].includes(status) && (
            <p>
              Revisit the supporting workpaper, linked letter and contract
              sources. Select a current reviewed revision.
            </p>
          )}
          {versions.map(
            (e) =>
              matches(e.payload) && (
                <article key={e.id}>
                  <div className="heading">
                    <h3>
                      {e.by} · {new Date(e.at).toLocaleString()}
                    </h3>
                    {canPrepare && (
                      <button
                        onClick={() => {
                          if (matches(e.payload)) start(e.payload);
                        }}
                      >
                        {versions.length > 1 ? "Use this version" : reviseLabel}
                      </button>
                    )}
                  </div>
                  <Details p={e.payload} events={events} revision={e.id} />
                  {(status === "Reviewed" ||
                    (status === "Awaiting review" && canReview)) &&
                    (status === "Reviewed" ||
                    identity(e.by) !== identity(actor) ? (
                      <Sign {...desk} e={e} />
                    ) : (
                      <p>Another auditor must review this revision.</p>
                    ))}
                </article>
              ),
          )}
          {history.length > 0 && (
            <details onToggle={(e) => expand(e.currentTarget.open)}>
              <summary>Previous revisions · {history.length}</summary>
              {expanded &&
                history.map(
                  (e) =>
                    matches(e.payload) && (
                      <details key={e.id}>
                        <summary>
                          {e.by} · {e.at}
                        </summary>
                        <Details
                          p={e.payload}
                          events={events}
                          revision={e.id}
                        />
                      </details>
                    ),
                )}
            </details>
          )}
        </>
      )}
    </div>
  );
}
