import { useEffect, useRef } from "react";
import {
  BookOpen,
  Files,
  ChartNoAxesCombined,
  NotebookPen,
  ScrollText,
  ClipboardCheck,
  PanelLeft,
  PanelRight,
  SlidersHorizontal,
} from "lucide-react";
import { sections, workflowFor, type Workflow } from "./workflows";
import type { Event } from "./core";

const icons = {
  Plan: BookOpen,
  Evidence: Files,
  Analyse: ChartNoAxesCombined,
  Workpapers: NotebookPen,
  Report: ScrollText,
  Review: ClipboardCheck,
};

export function WorkflowTabs({
  view,
  open,
  listing,
  toggleList,
  inspector,
  toggleInspector,
  matches,
  documentList,
  firm,
}: {
  view: string;
  open: (view: string) => void;
  listing: boolean;
  toggleList: () => void;
  inspector: boolean;
  toggleInspector: () => void;
  matches: boolean;
  documentList: boolean;
  firm: boolean;
}) {
  const selected = workflowFor(view);
  const last = useRef(new Map<Workflow, string>());
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    last.current.set(selected.title, view);
    strip.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const nav = document.querySelector("aside nav");
    if (nav) nav.scrollTop = 0;
  }, [selected, view]);
  const left = documentList ? "Invoice list" : "Transaction list";
  const right = matches ? "Match inspector" : "Engagement inspector";
  return (
    <div className="workflowStrip">
      <div>
        {(matches || documentList) && (
          <button
            className="listToggle"
            aria-label={left}
            title={left}
            aria-pressed={listing}
            onClick={toggleList}
          >
            <PanelLeft />
          </button>
        )}
      </div>
      <div
        role="tablist"
        aria-label="Audit workflow"
        ref={strip}
        onKeyDown={(e) => {
          const tabs = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]"),
          );
          const i = tabs.indexOf(e.target as HTMLButtonElement);
          if (i < 0 || e.ctrlKey || e.altKey || e.metaKey) return;
          const next: Record<string, number> = {
            ArrowLeft: (i + tabs.length - 1) % tabs.length,
            ArrowRight: (i + 1) % tabs.length,
            Home: 0,
            End: tabs.length - 1,
          };
          if (!Object.hasOwn(next, e.key)) return;
          e.preventDefault();
          tabs[next[e.key]].focus();
        }}
      >
        {sections.map((group) => {
          const Icon = icons[group.title];
          return (
            <button
              key={group.title}
              role="tab"
              id={"flow-" + group.title}
              aria-selected={group === selected}
              aria-controls="workflow-area"
              tabIndex={group === selected ? 0 : -1}
              onClick={() => {
                if (group !== selected)
                  open(last.current.get(group.title) ?? group.items[0][0]);
              }}
            >
              <Icon />
              {group.title}
            </button>
          );
        })}
      </div>
      <div>
        {!documentList && !firm && (
          <button
            className={matches ? "matchToggle" : "contextToggle"}
            title={right}
            aria-label={right}
            aria-pressed={inspector}
            onClick={toggleInspector}
          >
            <PanelRight />
          </button>
        )}
      </div>
    </div>
  );
}

// Count saved targets, not revisions. These totals describe the file and
// must not be interpreted as assessment of audit sufficiency or approval.
const records: Record<Workflow, [Event["payload"]["kind"], string][]> = {
  Plan: [
    ["plan", "Plans"],
    ["risk", "Recorded risks"],
    ["threshold", "Thresholds"],
  ],
  Evidence: [
    ["doc", "Source PDFs"],
    ["confirmation", "Confirmation records"],
    ["decision", "Decision records"],
  ],
  Analyse: [
    ["ledger", "Ledger imports"],
    ["sample", "Samples"],
    ["evaluation", "Evaluations"],
  ],
  Workpapers: [
    ["paper", "Saved papers"],
    ["estimate", "Estimate records"],
    ["group", "Group records"],
  ],
  Report: [
    ["report", "Reports"],
    ["closing", "Closing records"],
    ["representations", "Representation records"],
  ],
  Review: [
    ["paper", "Saved papers"],
    ["review", "Targets with reviews"],
    ["quality", "Quality records"],
  ],
};

export function EngagementInspector({
  events,
  view,
  name,
  period,
  total,
  reviewed,
  exceptions,
}: {
  events: Event[];
  view: string;
  name: string;
  period: string;
  total: number;
  reviewed: number;
  exceptions: number;
}) {
  const flow = workflowFor(view).title;
  const stats = records[flow];
  return (
    <section
      className="workflowInspector"
      aria-label="Engagement details"
      tabIndex={-1}
    >
      <div className="inspectorBar">
        <SlidersHorizontal />
        <h2>Engagement</h2>
      </div>
      <div className="workflowSummary">
        <strong>{name}</strong>
        <small>{period}</small>
        <h3>{flow === "Analyse" ? "Analysis" : flow} records</h3>
        <dl>
          {stats.map(([kind, label]) => (
            <div key={kind}>
              <dt>{label}</dt>
              <dd>
                {
                  new Set(
                    events
                      .filter((e) => e.payload.kind === kind)
                      .map((e) => e.target),
                  ).size
                }
              </dd>
            </div>
          ))}
        </dl>
        <h3>Transaction review</h3>
        <progress
          aria-label="Reviewed transactions"
          value={reviewed}
          max={total || 1}
        />
        <p>
          {reviewed} of {total} reviewed
        </p>
        <dl>
          <div>
            <dt>Exceptions</dt>
            <dd>{exceptions}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
