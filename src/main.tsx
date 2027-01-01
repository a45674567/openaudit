import { History as AuditHistory, Invoices } from "./records";
import { transactionIndex, rankInvoices } from "./speed";
import { comparativeEvent } from "./comparative-review";
import { digitalKey } from "./digital-review";
import appIcon from "../src-tauri/icons/64x64.png";
import { disclosureKey } from "./disclosures";
const ReturnedAccounts = lazy(() =>
  import("./returns-ui").then((m) => ({ default: m.ReturnedAccounts })),
);
import { returnedKey } from "./returned";
import { programmeKey, touchesProgramme } from "./programme";
import {
  workspaceTitle,
  workspaceKeys,
  WorkspaceOptions,
  companion,
  windowSelection,
  switchPane,
  browseList,
  focusAfterChange,
} from "./workspace";
import { PortableCheck } from "./portable-ui";
import { portableCopy } from "./background";
import { lazy, Suspense } from "react";
import { groupKey } from "./organisation";
const Specialist = lazy(() =>
  import("./specialist").then((m) => ({ default: m.Specialist })),
);
import practice from "../training/practice.html?raw";
const Currency = lazy(() =>
  import("./pack-ui").then((m) => ({ default: m.Currency })),
);
const AccountsPack = lazy(() =>
  import("./pack-ui").then((m) => ({ default: m.AccountsPack })),
);
const CycleDesk = lazy(() =>
  import("./cycles-ui").then((m) => ({ default: m.CycleDesk })),
);
const TieOut = lazy(() =>
  import("./tieout").then((m) => ({ default: m.TieOut })),
);
import { bridge, splitInvoices, rollover, preset, mappings } from "./pilot";
import {
  Conversations,
  Finder,
  Overview,
  Device,
  Trends,
  Compare,
} from "./pilot-ui";
import { Exercise, DrillSettings } from "./drill-ui";
import { isFrozen } from "./core";
import {
  useMacShell,
  windows,
  destinations,
  type Controls,
  type Destination,
} from "./desktop";
import "./apple.css";
type WindowsUI = typeof import("./windows");
import { identity as auditIdentity } from "./quality";
const QualityDesk = lazy(() =>
  import("./quality-ui").then((m) => ({ default: m.QualityDesk })),
);
const FilingDesk = lazy(() =>
  import("./filing-ui").then((m) => ({ default: m.FilingDesk })),
);
import { Archive, LockKeyhole } from "lucide-react";
const FirmDesk = lazy(() =>
  import("./firm-ui").then((m) => ({ default: m.FirmDesk })),
);
import { Building2, UserCheck } from "lucide-react";
const ProceduresDesk = lazy(() =>
  import("./procedures-ui").then((m) => ({ default: m.ProceduresDesk })),
);
const ServicesDesk = lazy(() =>
  import("./procedures-ui").then((m) => ({ default: m.ServicesDesk })),
);
const GovernanceDesk = lazy(() =>
  import("./governance-ui").then((m) => ({ default: m.GovernanceDesk })),
);
const ClaimsDesk = lazy(() =>
  import("./claims-ui").then((m) => ({ default: m.ClaimsDesk })),
);
const LawsDesk = lazy(() =>
  import("./laws-ui").then((m) => ({ default: m.LawsDesk })),
);
const RepresentationsDesk = lazy(() =>
  import("./representations-ui").then((m) => ({
    default: m.RepresentationsDesk,
  })),
);
const RelatedDesk = lazy(() =>
  import("./related-ui").then((m) => ({ default: m.RelatedDesk })),
);
import {
  Factory,
  ChartLine,
  MessagesSquare,
  Briefcase,
  Gavel,
  FileSignature,
  UsersRound,
  Network,
} from "lucide-react";
import { ComponentPicker, scopeFor } from "./component-ui";
const GroupDesk = lazy(() =>
  import("./group-ui").then((m) => ({ default: m.GroupDesk })),
);
const Estimates = lazy(() =>
  import("./estimates-ui").then((m) => ({ default: m.Estimates })),
);
const Reporting = lazy(() =>
  import("./reporting-ui").then((m) => ({ default: m.Reporting })),
);
const Finalisation = lazy(() =>
  import("./closing-ui").then((m) => ({ default: m.Finalisation })),
);
const Confirmations = lazy(() =>
  import("./confirmations-ui").then((m) => ({ default: m.Confirmations })),
);
const Misstatements = lazy(() =>
  import("./misstatements-ui").then((m) => ({ default: m.Misstatements })),
);
const Leads = lazy(() =>
  import("./leads-ui").then((m) => ({ default: m.Leads })),
);
import { FileSpreadsheet } from "lucide-react";
const Risks = lazy(() =>
  import("./risk-ui").then((m) => ({ default: m.Risks })),
);
import type { PaperStart } from "./risk";
const Research = lazy(() =>
  import("./research").then((m) => ({ default: m.Research })),
);
const Designer = lazy(() =>
  import("./designer-ui").then((m) => ({ default: m.Designer })),
);
import { controlKey } from "./designer";
const Programme = lazy(() =>
  import("./methods-ui").then((m) => ({ default: m.Programme })),
);
import { Verification, Trace } from "./verification-ui";
import { Binder, RolloverChoice, TeamPeriod } from "./binder";
import { carry } from "./financial";
const PaymentReview = lazy(() =>
  import("./advanced-ui").then((m) => ({ default: m.PaymentReview })),
);
const Ledger = lazy(() =>
  import("./ledger-ui").then((m) => ({ default: m.Ledger })),
);
import { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Calculator,
  ScrollText,
  CalendarCheck,
  PanelLeft,
  Mail,
  Scale,
  ShieldAlert,
  Layers,
  Plus,
  Cloud,
  Files,
  Table2,
  ChartNoAxesCombined,
  TriangleAlert,
  History,
  Settings,
  ArrowDownToLine,
  ArrowUpFromLine,
  Search,
  ChevronDown,
  Check,
  X,
  FolderOpen,
  ClipboardCheck,
  MessageSquare,
  FileText,
  BookOpen,
  HardDrive,
  Link2,
  ArrowLeft,
} from "lucide-react";
import { Client, Requests, identity } from "./requests";
import { Inbox } from "lucide-react";
import {
  Gate,
  Password,
  Lock,
  VaultSettings,
  lockWorkspace,
  useVaultTimeout,
} from "./security";
import { protect, unlockPackage } from "./protection";
import {
  expired,
  isUnlocked,
  engagementIds,
  engagementReader,
  engagementHeaders,
  db,
  save,
  seed,
  sync,
  RecoveryError,
  AccessEnded,
  type Connection,
} from "./store";
import {
  amount,
  analyse,
  current,
  decimal,
  event,
  money,
  uuid,
  type Box,
  type Event,
  type Row,
  type Doc,
  type Decision,
} from "./core";
import { sheet, columns, listing, restore, download, workbook } from "./files";
import { appleDesktop } from "./acceleration";
import { inspectPdf, ocrBatch } from "./pdf";
import {
  ExcelReview,
  LayoutPicker,
  Extracted,
  Allocator,
  Register as AllocationRegister,
  Bank,
} from "./evidence-ui";
import { emptyLayout, extractionKey } from "./extraction";
import { usage, allocationKey } from "./settlement";
import "./evidence.css";
const Sampling = lazy(() =>
  import("./sampling-ui").then((m) => ({ default: m.Sampling })),
);
const Papers = lazy(() =>
  import("./engagement").then((m) => ({ default: m.Papers })),
);
const Completion = lazy(() =>
  import("./engagement").then((m) => ({ default: m.Completion })),
);
const Materiality = lazy(() =>
  import("./engagement").then((m) => ({ default: m.Materiality })),
);
import { NotebookPen, ShieldCheck, ListChecks } from "lucide-react";
import { Viewer } from "./viewer";
import "@fontsource-variable/inter";
import "./style.css";
import "./studio.css";
import { toolGroups, workflowFor } from "./workflows";
import { WorkflowTabs, EngagementInspector } from "./workflow-ui";

import { useAppearance, setAppearance, type Appearance } from "./appearance";
import { Fields, Filmstrip } from "./studio";
import { Sun, Moon, SlidersHorizontal, Split } from "lucide-react";
if (
  import.meta.env.PROD &&
  "serviceWorker" in navigator &&
  !("__TAURI_INTERNALS__" in window)
)
  navigator.serviceWorker.register("/sw.js");
const icons: Record<Destination, typeof Table2> = {
  Workbench: Table2,
  Documents: Files,
  Requests: Inbox,
  Confirmations: Mail,
  Exceptions: TriangleAlert,
  Reviews: ClipboardCheck,
  Analytics: ChartNoAxesCombined,
  "Lead schedules": FileSpreadsheet,
  Sampling: ListChecks,
  Research: Search,
  Planning: BookOpen,
  Risks: ShieldAlert,
  Workpapers: NotebookPen,
  "Service organisations": Factory,
  "Analytical procedures": ChartLine,
  Governance: MessagesSquare,
  "Litigation and claims": Briefcase,
  "Laws and regulations": Gavel,
  Representations: FileSignature,
  "Related parties": UsersRound,
  "Group audit": Network,
  Estimates: Calculator,
  Misstatements: Scale,
  Finalisation: CalendarCheck,
  Reporting: ScrollText,
  Quality: UserCheck,
  "Firm quality": Building2,
  Completion: ShieldCheck,
  "File assembly": Archive,
  Activity: History,
};
const label = (e: Event) =>
  e.payload.kind === "eng" ? e.payload.name + " · " + e.payload.period : "";
const short = (date: string) =>
  new Date(date).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const profile = () => localStorage.getItem("profile") || "Local auditor";
const connect = (id: string) =>
  JSON.parse(
    sessionStorage.getItem("sync" + id) || "null",
  ) as Connection | null;
const order = (a: Event, b: Event) =>
  a.at.localeCompare(b.at) || a.id.localeCompare(b.id);
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header>
        <b>{title}</b>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function OfflineStatus() {
  const desktop = "__TAURI_INTERNALS__" in window;
  const worker = navigator.serviceWorker;
  const [cached, setCached] = useState(!!worker?.controller);
  useEffect(() => {
    const changed = () => setCached(!!worker?.controller);
    worker?.addEventListener("controllerchange", changed);
    changed();
    return () => worker?.removeEventListener("controllerchange", changed);
  }, [worker]);
  return (
    <p role="status">
      {desktop || cached
        ? "App ready for offline use."
        : worker && import.meta.env.PROD
          ? "Offline cache not ready. Stay connected until installation finishes."
          : "Offline caching requires the desktop app or a production build on HTTPS or localhost."}
    </p>
  );
}
function App({ win }: { win?: WindowsUI }) {
  useVaultTimeout();
  const { dark, appearance } = useAppearance();
  const all = useLiveQuery(engagementIds);
  const grants = useLiveQuery(
    async () => new Map((await db.grants.toArray()).map((g) => [g.eng, g])),
  );
  const [clock, tick] = useState(Date.now);
  useEffect(() => {
    const wake = () => tick(Date.now());
    const next = Math.min(
      ...[...(grants?.values() || [])]
        .map((g) => g.expires)
        .filter((v) => v > Date.now()),
    );
    const timer = setTimeout(
      wake,
      Math.min(60000, Math.max(5, next - Date.now() + 5)),
    );
    window.addEventListener("focus", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", wake);
    };
  }, [clock, grants]);
  const receipts = useLiveQuery(
    async () =>
      new Map((await db.receipts.toArray()).map((r) => [r.id, r.actor])),
  );
  const [eng, G] = useState(
      windowSelection.getItem("eng") || localStorage.getItem("eng") || "",
    ),
    [view, V] = useState("Workbench"),
    [id, I] = useState(""),
    [modal, M] = useState(""),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [search, Q] = useState(""),
    [filter, F] = useState("All"),
    [side, H] = useState(innerWidth > 980),
    [syncState, U] = useState(""),
    [version, R] = useState(0),
    [docId, D] = useState(""),
    [width, resize] = useState(47),
    [page, L] = useState(0);
  const [input, A] = useState<{
    name: string;
    rows: string[][];
    map: number[];
  }>();
  const [paperStart, setPaperStart] = useState<PaperStart>();
  const [layout, selectLayout] = useState(emptyLayout);
  useEffect(() => {
    selectLayout(emptyLayout);
  }, [eng, modal]);
  const exporting = useRef<AbortController | null>(null);
  const [building, buildingNow] = useState(false);
  async function archive(verified = false) {
    const controller = new AbortController();
    exporting.current = controller;
    buildingNow(true);
    try {
      return await portableCopy(ev, verified, controller.signal);
    } finally {
      exporting.current = null;
      buildingNow(false);
    }
  }
  const setup = useRef(false);
  useEffect(() => {
    if (companion && eng) windowSelection.setItem("eng", eng);
    document.title =
      (companion ? "Second workspace · " : "") + view + " · OpenAudit";
  }, [eng, view]);
  const [showList, setShowList] = useState(true);
  const [showMatch, setShowMatch] = useState(true);
  const [showContext, setShowContext] = useState(true);
  const [compact, compactMode] = useState(innerWidth <= 980);
  useEffect(() => {
    const changed = () => compactMode(innerWidth <= 980);
    window.addEventListener("resize", changed);
    return () => window.removeEventListener("resize", changed);
  }, []);
  function toggleSide() {
    H(!side);
    focusAfterChange(
      side
        ? 'main button[aria-label="Show sidebar"]'
        : '.app > aside button[aria-label="Hide sidebar"]',
    );
  }
  function select(key: string) {
    G(key);
    windowSelection.setItem("eng", key);
    go("Workbench");
    M("");
  }
  function go(name: string, focus = true) {
    setPaperStart(undefined);
    setShowList(true);
    V(name);
    I("");
    D("");
    Q("");
    F("All");
    L(0);
    if (innerWidth < 981) H(false);
    if (focus)
      focusAfterChange(
        ".workflowArea > .content, .workflowArea > .split > .listing, .workflowArea > .gate",
      );
  }
  async function run(fn: () => Promise<unknown>, msg = "Working…") {
    B(msg);
    E("");
    try {
      await fn();
    } catch (e) {
      E(String(e));
    } finally {
      B("");
    }
  }
  useEffect(() => {
    if (!all || setup.current) return;
    setup.current = true;
    if (!all.length)
      run(async () => select(await seed()), "Opening sample engagement…");
    else if (!all.includes(eng)) select(all[0]);
  }, [all]);
  useEffect(() => {
    const c = connect(eng);
    let live = true,
      t: number;
    if (!c) {
      U("");
      return;
    }
    async function poll() {
      try {
        await sync(eng, c!);
        if (live) U("Synced");
      } catch (e) {
        if (live && e instanceof AccessEnded) {
          sessionStorage.removeItem("sync" + eng);
          U("Access denied");
          E(e.message);
          return;
        }
        if (live && e instanceof RecoveryError) {
          sessionStorage.removeItem("sync" + eng);
          U("Check recovery");
          E(e.message);
          return;
        }
        if (live)
          U(String(e).includes("403") ? "Access denied" : "Sync paused");
      }
      if (live) t = window.setTimeout(poll, 5000);
    }
    U("Syncing…");
    poll();
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [eng, version]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector("dialog[open]")
      )
        return;
      if (!modal && !busy && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === "F6") {
          e.preventDefault();
          switchPane(e.shiftKey);
          return;
        }
        if (e.key === "F1" && !locked) {
          e.preventDefault();
          M(workspaceTitle);
          return;
        }
        if (e.key === "Escape" && side && compact) {
          e.preventDefault();
          toggleSide();
          return;
        }
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === (localStorage.getItem("finderKey") || "k") &&
        !modal &&
        !busy &&
        !locked
      ) {
        e.preventDefault();
        M("Find and navigate");
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "f" && !modal) {
        const s = document.querySelector<HTMLInputElement>("#search");
        if (s) {
          e.preventDefault();
          if (s.getClientRects().length) s.focus();
          else {
            setShowList(true);
            if (innerWidth <= 830) I("");
            focusAfterChange("#search");
          }
        }
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [modal, busy, grants, eng, clock, compact, side]);
  const grant = grants?.get(eng);
  const locked = !grants || expired(grant);
  useEffect(() => () => exporting.current?.abort(), [eng, locked]);
  useEffect(() => {
    if (
      locked &&
      modal &&
      modal !== "Sync" &&
      modal !== "Engagements" &&
      modal !== "Settings"
    )
      M("");
  }, [locked, modal]);
  const headers = useLiveQuery(
    () =>
      modal === "Engagements" && all
        ? engagementHeaders(all)
        : Promise.resolve([]),
    [modal, all],
  );
  const read = useMemo(() => engagementReader(eng), [eng, locked]);
  const active = useLiveQuery(
    () =>
      locked || !eng ? Promise.resolve({ eng, events: [] as Event[] }) : read(),
    [read, eng, locked],
  );
  const ev = useMemo(
    () =>
      !locked && active?.eng === eng ? [...active.events].sort(order) : [],
    [locked, active, eng],
  );
  const {
    rows,
    docs: documents,
    state,
    heads,
  } = useMemo(() => current(ev), [ev]);
  const docs = useMemo(
    () =>
      documents.filter(
        (d) =>
          !d.annualPages &&
          !d.contractPages &&
          !d.servicePages &&
          !d.communicationPages &&
          !d.claimPages &&
          !d.confirmationPages &&
          !d.representationPages,
      ),
    [documents],
  );
  const selected = ev.find((e) => e.payload.kind === "eng");
  const status = (r: Row) => state(r.id).status;
  const rank = useMemo(() => rankInvoices(docs), [docs]);
  const searchRows = useMemo(() => transactionIndex(rows), [rows]);
  const { exceptions, reviewed } = useMemo(() => {
    let reviewed = 0;
    const exceptions = rows.filter((r) => {
      const item = state(r.id);
      if (item.status === "Reviewed") reviewed++;
      return ["Exception", "Rejected", "Conflict"].includes(
        item.decision?.status || item.status,
      );
    });
    return { exceptions, reviewed };
  }, [rows, state]);
  const filteredRows = useMemo(() => searchRows(search), [searchRows, search]);
  const list = useMemo(() => {
    const group = view === "Exceptions" ? new Set(exceptions) : null;
    if (!group && view !== "Reviews" && filter === "All") return filteredRows;
    return filteredRows.filter(
      (r) =>
        (!group || group.has(r)) &&
        (view !== "Reviews" || state(r.id).decision) &&
        (filter === "All" || state(r.id).status === filter),
    );
  }, [state, view, exceptions, filteredRows, filter]);
  const row = list.find((r) => r.id === id) || list[page * 100],
    doc = docs.find((d) => d.id === docId) || docs[0];
  const plans = heads.get(eng) || [],
    plan = plans[0]?.payload;
  const batches = ev.filter((e) => e.payload.kind === "batch");
  function append(
    payload: Event["payload"],
    target?: string,
    parents?: string[],
    saved?: () => void,
    attachments: Event[] = [],
    extensions?: Event["extensions"],
  ) {
    return run(async () => {
      const revision = event(eng, payload, target, parents);
      if (extensions) revision.extensions = extensions;
      await save(
        [...attachments, revision],
        extensions?.[groupKey] ||
          extensions?.[disclosureKey] ||
          extensions?.[digitalKey] ||
          comparativeEvent(revision) ||
          extensions?.[returnedKey] ||
          extensions?.[controlKey] ||
          (touchesProgramme(revision) &&
            (extensions?.[programmeKey] ||
              ev.some((v) => v.extensions?.[programmeKey])))
          ? ev
          : undefined,
      );
      saved?.();
      M("");
    });
  }
  function pick(r: Row) {
    I(r.id);
    D("");
  }
  const context = {
    teamRole: grant?.role,
    teamConnection: connect(eng),
    events: ev,
    actor: grant?.name || connect(eng)?.name || profile(),
    append,
    pick: (r: Row) => {
      go("Workbench");
      pick(r);
      L(
        Math.floor(
          Math.max(
            0,
            rows.findIndex((v) => v.id === r.id),
          ) / 100,
        ),
      );
    },
  };
  const saveMap = () => {
    if (input && !isUnlocked())
      localStorage.setItem(
        "map" + JSON.stringify(input.rows[0]),
        JSON.stringify(input.map),
      );
  };
  const notice = error && (
    <div role="alert">
      {error}
      <button aria-label="Dismiss error" onClick={() => E("")}>
        <X />
      </button>
    </div>
  );
  const frozen = isFrozen(ev);
  const firm = view === "Firm quality";
  const controls: Controls = {
    state: {
      view,
      appearance,
      title: view === "Workbench" ? "Evidence Workbench" : view,
      engagement:
        selected?.payload.kind === "eng" ? selected.payload.name : "Engagement",
      period: selected?.payload.kind === "eng" ? selected.payload.period : "",
      sync: syncState || (grant ? "Offline copy" : "Local workspace"),
      exceptions: exceptions.length,
      side,
      canImport: !frozen && !firm && !locked && grant?.role !== "reviewer",
      canExport: !firm && !locked,
      blocked: !!(modal || busy),
      vault: isUnlocked(),
    },
    send(action) {
      const s = controls.state;
      if (s.blocked) return;
      if (action === "Toggle") toggleSide();
      else if (action === "Workspace" && !locked) M(workspaceTitle);
      else if (action === "Lock" && s.vault) lockWorkspace();
      else if (destinations.has(action)) go(action);
      else if (
        ["Sync", "Engagements", "Settings"].includes(action) ||
        (action === "Import" && s.canImport) ||
        (action === "Export" && s.canExport)
      )
        M(action);
    },
  };
  const native = useMacShell(controls);
  const { state: s } = controls;
  const matches = ["Workbench", "Exceptions", "Reviews"].includes(view);
  const documentList = view === "Documents";
  const workflow = workflowFor(view);
  const hasContext = !firm && !matches && !documentList && selected && !locked;

  return (
    <div
      className="app"
      data-shell={native ? "swift" : win ? "fluent" : "standard"}
      data-side={side}
    >
      {side && (
        <button
          className="drawerScrim"
          aria-label="Dismiss sidebar"
          onClick={toggleSide}
        />
      )}
      {native ? null : win ? (
        <win.Sidebar {...controls} />
      ) : (
        side && (
          <aside aria-label="Workspace">
            <header>
              <img src={appIcon} alt="" width="28" height="28" />
              OpenAudit
              <button aria-label="Hide sidebar" onClick={toggleSide}>
                <PanelLeft />
              </button>
            </header>
            <button className="client" onClick={() => M("Engagements")}>
              <FolderOpen />
              <span>
                {s.engagement}
                <small>{s.period}</small>
              </span>
              <ChevronDown />
            </button>
            <nav className="workspaceNav" aria-label="Audit tools">
              {toolGroups(view).map((group) => (
                <div className="menuGroup" key={group.title}>
                  <h4>{group.title}</h4>
                  {group.items.map(([name]) => {
                    const Icon = icons[name];
                    return (
                      <button
                        key={name}
                        aria-current={view === name}
                        onClick={() => go(name)}
                      >
                        <Icon />
                        {name}
                        {name === "Exceptions" && !!exceptions.length && (
                          <em>{exceptions.length}</em>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
            <button className="workspaceSync" onClick={() => M("Sync")}>
              {syncState ? <Cloud /> : <HardDrive />}
              {s.sync}
            </button>
            <button onClick={() => M("Settings")}>
              <Settings />
              Settings
            </button>
            {isUnlocked() && <Lock />}
          </aside>
        )
      )}
      <main aria-label={s.title} inert={!native && compact && side}>
        <div role="status" className="oaAnnounce">
          {companion ? "Second workspace · " : ""}
          {s.title} · {s.engagement} · {s.period}
        </div>
        {native ? null : win ? (
          <win.CommandBar {...controls} />
        ) : (
          <header className="bar">
            {!side && (
              <button aria-label="Show sidebar" onClick={toggleSide}>
                <PanelLeft />
              </button>
            )}
            <button
              className="studioImport"
              disabled={!s.canImport}
              onClick={() => M("Import")}
            >
              <ArrowDownToLine />
              Import
            </button>
            <strong>{s.title}</strong>
            <button
              className="studioFind"
              aria-label="Find and navigate"
              title="Find and navigate"
              disabled={locked}
              onClick={() => M("Find and navigate")}
            >
              <Search />
              <span>Find tools and evidence</span>
              <kbd>
                {/Macintosh/.test(navigator.userAgent) ? "⌘" : "Ctrl"}{" "}
                {localStorage.getItem("finderKey") === "j" ? "J" : "K"}
              </kbd>
            </button>
            <button
              className="studioMode"
              aria-label={
                dark ? "Switch to light theme" : "Switch to dark theme"
              }
              title={dark ? "Switch to light theme" : "Switch to dark theme"}
              onClick={() => setAppearance(dark ? "light" : "dark")}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              aria-label={workspaceTitle}
              title="Workspaces and shortcuts (F1)"
              disabled={locked}
              onClick={() => M(workspaceTitle)}
            >
              <Layers />
            </button>
            <button
              className="studioExport"
              disabled={!s.canExport}
              onClick={() => M("Export")}
            >
              <ArrowUpFromLine />
              Export
            </button>
          </header>
        )}
        {!modal && notice}
        {!firm && !locked && grant?.component && (
          <div className="fileNotice">
            <LockKeyhole />
            Component workspace · {grant.component} · {grant.role}
          </div>
        )}
        {!firm && frozen && view !== "File assembly" && (
          <div className="fileNotice">
            <LockKeyhole />
            Original work is read-only.
            <button onClick={() => go("File assembly")}>
              View filing history
            </button>
          </div>
        )}
        {!locked && (
          <WorkflowTabs
            key={eng}
            view={view}
            open={(name) => go(name, false)}
            matches={matches}
            documentList={documentList}
            firm={firm}
            listing={showList}
            toggleList={() => setShowList(!showList)}
            inspector={matches ? showMatch : showContext}
            toggleInspector={() =>
              matches ? setShowMatch(!showMatch) : setShowContext(!showContext)
            }
          />
        )}
        <div
          className="workflowArea"
          id="workflow-area"
          role={locked ? undefined : "tabpanel"}
          aria-labelledby={locked ? undefined : "flow-" + workflow.title}
          data-list={showList}
        >
          <Suspense
            key={view}
            fallback={
              <div role="status" className="group">
                Opening workflow…
              </div>
            }
          >
            {firm && <FirmDesk localName={profile()} />}
            {!firm && locked && grants && (
              <div
                className="gate group"
                tabIndex={-1}
                role="region"
                aria-label="Access status"
              >
                <h2>
                  {grant?.blocked === "denied"
                    ? "Firm access withdrawn"
                    : grant?.blocked === "local"
                      ? "Engagement locked"
                      : "Firm access expired"}
                </h2>
                <p>
                  Reconnect to verify your access. Your pending changes remain
                  on this device.
                </p>
                <button className="primary" onClick={() => M("Sync")}>
                  Reconnect
                </button>
              </div>
            )}
            {!firm &&
              selected &&
              (matches ? (
                <div
                  className={"split workSplit " + (id ? "detail" : "")}
                  style={{
                    gridTemplateColumns:
                      "clamp(270px," +
                      (width - 18) +
                      "%,min(460px,42%)) minmax(0,1fr)",
                  }}
                >
                  <section
                    className="listing"
                    aria-label="Transactions"
                    tabIndex={-1}
                  >
                    <div className="heading">
                      <h2>
                        Transactions <em>{list.length}</em>
                      </h2>
                      <select
                        aria-label="Filter status"
                        value={filter}
                        onChange={(e) => {
                          F(e.target.value);
                          L(0);
                          I("");
                        }}
                      >
                        {[
                          "All",
                          "Pending",
                          "Matched",
                          "Exception",
                          "Rejected",
                          "Reviewed",
                          "Conflict",
                        ].map((f) => (
                          <option key={f} value={f}>
                            {f === "All" ? "All statuses" : f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="search">
                      <Search />
                      <input
                        aria-label="Search transactions"
                        id="search"
                        placeholder="Search transactions"
                        value={search}
                        onChange={(e) => {
                          Q(e.target.value);
                          L(0);
                          I("");
                        }}
                      />
                    </label>
                    <div className="cols">
                      <span>Supplier</span>
                      <span>Date</span>
                      <span>Amount</span>
                      <span>Status</span>
                    </div>
                    <div className="scroll" onKeyDown={browseList}>
                      {list.slice(page * 100, page * 100 + 100).map((r) => (
                        <button
                          className="cols line"
                          key={r.id}
                          aria-current={r === row}
                          tabIndex={r === row ? 0 : -1}
                          onClick={(e) => {
                            pick(r);
                            if (!e.detail || innerWidth <= 830)
                              focusAfterChange("main .detailPane");
                          }}
                        >
                          <span>
                            <b title={r.supplier}>{r.supplier}</b>
                            <small>{r.invoice || "No reference"}</small>
                          </span>
                          <span title={r.date}>{short(r.date)}</span>
                          <span>{money(r.cents)}</span>
                          <span className={"tag " + status(r)}>
                            {status(r)}
                          </span>
                        </button>
                      ))}
                      {!list.length && (
                        <div className="empty">
                          {rows.length
                            ? "No transactions in this view"
                            : "Import a CSV or Excel listing to begin."}
                        </div>
                      )}
                    </div>
                    <footer>
                      {list.length > 100 && (
                        <>
                          <button
                            disabled={!page}
                            onClick={() => {
                              I("");
                              L(page - 1);
                            }}
                          >
                            Previous
                          </button>
                          <button
                            disabled={page * 100 + 100 >= list.length}
                            onClick={() => {
                              I("");
                              L(page + 1);
                            }}
                          >
                            Next
                          </button>
                        </>
                      )}
                      <span className="grow" />
                      <input
                        type="range"
                        className="panelSize"
                        aria-label="Transaction panel width"
                        min="34"
                        max="64"
                        step="1"
                        value={width}
                        onChange={(e) => resize(Number(e.target.value))}
                      />
                      <span>Total AUD</span>
                      <b>
                        {money(list.reduce((n, r) => n + BigInt(r.cents), 0n))}
                      </b>
                    </footer>
                  </section>
                  <section
                    className="detailPane"
                    tabIndex={-1}
                    aria-label={
                      row
                        ? "Evidence for " + row.supplier + " " + row.invoice
                        : "Evidence"
                    }
                  >
                    {row ? (
                      <>
                        <button
                          className="back"
                          onClick={() => {
                            I("");
                            focusAfterChange(
                              "main .listing [aria-current=true]",
                            );
                          }}
                        >
                          <ArrowLeft />
                          Transactions
                        </button>
                        <Inspect
                          rank={rank}
                          key={
                            row.id +
                            state(row.id)
                              .versions.map((e) => e.id)
                              .join() +
                            docs.length
                          }
                          {...{ row, docs, ev, append }}
                          inspect={showMatch}
                          actor={context.actor}
                          readOnly={!controls.state.canImport}
                          info={state(row.id)}
                          notes={() => M("Review")}
                        />
                      </>
                    ) : (
                      <div className="empty">Select a transaction</div>
                    )}
                  </section>
                </div>
              ) : view === "Documents" ? (
                <div className={"split workSplit " + (docId ? "detail" : "")}>
                  <section
                    className="listing"
                    aria-label="Invoices"
                    tabIndex={-1}
                  >
                    <h2>
                      Invoices <em>{docs.length}</em>
                    </h2>
                    <Invoices key={eng} docs={docs} current={doc} choose={D} />
                  </section>
                  <section
                    className="detailPane"
                    tabIndex={-1}
                    aria-label={doc ? "Document " + doc.name : "Document"}
                  >
                    {doc && (
                      <>
                        <button
                          className="back"
                          onClick={() => {
                            D("");
                            focusAfterChange(
                              "main .listing [aria-current=true]",
                            );
                          }}
                        >
                          <ArrowLeft />
                          Invoices
                        </button>
                        <Extracted
                          source={ev.find(
                            (e) =>
                              e.payload.kind === "doc" && e.target === doc.id,
                          )}
                        />
                        <Compare key={doc.id} doc={doc} docs={docs} />
                        <p>
                          {doc.supplier} · {doc.date} · {doc.engine} · ABN{" "}
                          {doc.abn || "—"} · GST {doc.gst || "—"}
                        </p>
                      </>
                    )}
                  </section>
                </div>
              ) : (
                <div
                  className="content"
                  tabIndex={-1}
                  role="region"
                  aria-label={s.title + " tools"}
                >
                  {view === "Research" ? (
                    <Research key={eng} docs={docs} />
                  ) : view === "Confirmations" ? (
                    <Confirmations
                      key={eng}
                      {...context}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      openPaper={(target) => {
                        go("Workpapers");
                        setPaperStart({ target });
                      }}
                    />
                  ) : view === "Requests" ? (
                    <Requests
                      key={eng}
                      c={connect(eng)}
                      events={ev}
                      eng={eng}
                    />
                  ) : view === "Lead schedules" ? (
                    <Leads
                      key={eng}
                      {...context}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      analytics={() => go("Analytics")}
                      openPaper={(target) => {
                        go("Workpapers");
                        setPaperStart({ target });
                      }}
                    />
                  ) : view === "Sampling" ? (
                    <Sampling key={eng} {...context} />
                  ) : view === "Workpapers" ? (
                    <>
                      <Binder
                        key={"binder-" + eng}
                        events={ev}
                        open={(target) => setPaperStart({ target })}
                      />
                      <Papers
                        key={eng + ":" + (paperStart?.target ?? "")}
                        {...context}
                        start={paperStart}
                      />
                    </>
                  ) : view === "Risks" ? (
                    <Risks
                      key={eng}
                      {...context}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      openPaper={(start) => {
                        go("Workpapers");
                        setPaperStart(start);
                      }}
                    />
                  ) : view === "Service organisations" ? (
                    <ServicesDesk
                      key={eng}
                      {...context}
                      canReview={grant?.role !== "preparer"}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      open={go}
                    />
                  ) : view === "Analytical procedures" ? (
                    <ProceduresDesk
                      key={eng}
                      {...context}
                      canReview={grant?.role !== "preparer"}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      open={go}
                    />
                  ) : view === "Governance" ? (
                    <GovernanceDesk
                      key={eng}
                      {...context}
                      canReview={grant?.role !== "preparer"}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      open={go}
                    />
                  ) : view === "Litigation and claims" ? (
                    <ClaimsDesk
                      key={eng}
                      {...context}
                      canReview={grant?.role !== "preparer"}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      open={go}
                    />
                  ) : view === "Laws and regulations" ? (
                    <LawsDesk
                      key={eng}
                      {...context}
                      canReview={grant?.role !== "preparer"}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      open={go}
                    />
                  ) : view === "Representations" ? (
                    <RepresentationsDesk
                      key={eng}
                      {...context}
                      canReview={grant?.role !== "preparer"}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      open={go}
                    />
                  ) : view === "Related parties" ? (
                    <RelatedDesk
                      key={eng}
                      {...context}
                      canReview={grant?.role !== "preparer"}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      open={go}
                    />
                  ) : view === "Group audit" ? (
                    <>
                      <Currency key={"currency-" + eng} />
                      <GroupDesk
                        scope={scopeFor(eng, connect(eng))}
                        checkedGroup={grant?.checkedGroup}
                        checkedAt={grant?.renewed}
                        canImport={controls.state.canImport}
                        key={eng}
                        {...context}
                        canReview={grant?.role !== "preparer"}
                        canPrepare={!frozen && grant?.role !== "reviewer"}
                        open={go}
                      />
                    </>
                  ) : view === "Estimates" ? (
                    <Estimates
                      key={eng}
                      {...context}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      openPaper={(target) => {
                        go("Workpapers");
                        setPaperStart({ target });
                      }}
                    />
                  ) : view === "Misstatements" ? (
                    <Misstatements
                      key={eng}
                      {...context}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      planning={() => go("Planning")}
                      openPaper={(target) => {
                        go("Workpapers");
                        setPaperStart({ target });
                      }}
                    />
                  ) : view === "Finalisation" ? (
                    <Finalisation
                      key={eng}
                      {...context}
                      canPrepare={!frozen && grant?.role !== "reviewer"}
                      openPaper={(target) => {
                        go("Workpapers");
                        setPaperStart({ target });
                      }}
                    />
                  ) : view === "Reporting" ? (
                    <>
                      <AccountsPack
                        append={append}
                        key={"accounts-" + eng}
                        events={ev}
                        actor={context.actor}
                        disabled={!controls.state.canImport}
                      />
                      <ReturnedAccounts
                        key={"returned-" + eng}
                        events={ev}
                        actor={context.actor}
                        append={append}
                        disabled={!controls.state.canImport}
                      />
                      <Trace events={ev} />
                      <Verification
                        key={"check-" + eng}
                        events={ev}
                        actor={context.actor}
                        disabled={!controls.state.canImport}
                      />
                      <Reporting
                        key={eng}
                        {...context}
                        canPrepare={!frozen && grant?.role !== "reviewer"}
                      />
                    </>
                  ) : view === "Quality" ? (
                    <QualityDesk
                      key={eng}
                      {...context}
                      role={grant?.role}
                      open={go}
                    />
                  ) : view === "File assembly" ? (
                    <FilingDesk
                      key={eng}
                      {...context}
                      role={grant?.role}
                      connection={connect(eng)}
                      open={go}
                    />
                  ) : view === "Completion" ? (
                    <>
                      <Overview {...context} go={go} />
                      <Completion {...context} />
                    </>
                  ) : view === "Analytics" ? (
                    <>
                      <Ledger
                        key={eng}
                        {...context}
                        disabled={!controls.state.canImport}
                      />
                      <PaymentReview
                        key={"similar-" + eng}
                        rows={rows}
                        pick={context.pick}
                      />
                      <CycleDesk
                        key={"cycle-" + eng}
                        {...context}
                        disabled={!controls.state.canImport}
                      />
                      <AllocationRegister events={ev} open={context.pick} />
                      <Bank
                        key={"bank-" + eng}
                        events={ev}
                        by={context.actor}
                        disabled={!controls.state.canImport}
                        commit={save}
                      />
                      <Trends {...context} />
                      <TieOut {...context} />
                      <h2>Transaction tests</h2>
                      <p>
                        Flags for investigation across {rows.length} imported
                        transactions.
                      </p>
                      {analyse(rows)
                        .filter((a) => a.flags.length)
                        .map(({ r, flags }) => (
                          <button
                            className="doc"
                            key={r.id}
                            onClick={() => {
                              go("Workbench");
                              pick(r);
                            }}
                          >
                            {r.supplier} · {r.invoice}
                            <span className="grow" />
                            {flags.join(", ")} · {money(r.cents)}
                          </button>
                        ))}
                      <h2>Import reconciliation</h2>
                      {batches.map(
                        (e) =>
                          e.payload.kind === "batch" && (
                            <p key={e.id}>
                              {e.payload.source} · {e.payload.count} rows ·{" "}
                              {money(BigInt(e.payload.total))} ·{" "}
                              {e.payload.rejected.length} rejected
                              <br />
                              {e.payload.rejected.join(" / ")}
                            </p>
                          ),
                      )}
                    </>
                  ) : view === "Planning" ? (
                    <>
                      {" "}
                      <Programme
                        key={"programme-" + eng}
                        {...context}
                        disabled={!controls.state.canImport}
                      />
                      <Specialist
                        actor={context.actor}
                        events={ev}
                        key={"specialist-" + eng}
                        append={append}
                        disabled={!controls.state.canImport}
                      />
                      <Designer
                        key={"design-" + eng}
                        {...context}
                        disabled={!controls.state.canImport}
                      />
                      <Materiality key={eng} {...context} />
                      <form
                        key={plans.map((e) => e.id).join()}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          append(
                            {
                              kind: "plan",
                              risk: String(f.get("risk")),
                              assertion: String(f.get("assertion")),
                              procedure: String(f.get("procedure")),
                              materiality: String(f.get("materiality")),
                              conclusion: String(f.get("conclusion")),
                            },
                            eng,
                            plans.map((e) => e.id),
                          );
                        }}
                      >
                        <h2>Engagement strategy · ASA 300</h2>
                        {plans.length > 1 && (
                          <>
                            Conflicting versions. Reconcile before saving.
                            {plans.map((p) => (
                              <pre key={p.id}>
                                {JSON.stringify(p.payload, null, 2)}
                              </pre>
                            ))}
                          </>
                        )}
                        {(
                          [
                            "risk",
                            "assertion",
                            "procedure",
                            "materiality",
                            "conclusion",
                          ] as const
                        ).map((k) => (
                          <label key={k}>
                            {k[0].toUpperCase() + k.slice(1)}
                            <textarea
                              name={k}
                              defaultValue={
                                plan?.kind === "plan" ? plan[k] : ""
                              }
                            />
                          </label>
                        ))}
                        <button disabled={frozen} className="primary">
                          Save plan
                        </button>
                      </form>
                    </>
                  ) : (
                    <>
                      <AuditHistory key={eng} events={ev} receipts={receipts} />
                    </>
                  )}
                </div>
              ))}
          </Suspense>
          {hasContext && showContext && (
            <EngagementInspector
              view={view}
              events={ev}
              name={s.engagement}
              period={s.period}
              total={rows.length}
              reviewed={reviewed}
              exceptions={exceptions.length}
            />
          )}
        </div>
      </main>
      {modal && (
        <Modal title={modal} close={() => M("")}>
          {notice}
          {modal === workspaceTitle && !locked && (
            <>
              {workspaceKeys()}
              <p>
                Move through a transaction or invoice list without changing the
                open record. Use Enter to open the focused record. In the
                viewer, expand Page text to select evidence.
              </p>
              <WorkspaceOptions close={() => M("")} />
            </>
          )}
          {modal === "Find and navigate" && !locked && (
            <Finder
              events={ev}
              go={(name) => {
                go(name);
                M("");
              }}
              pick={(r) => {
                context.pick(r);
                M("");
              }}
              document={(id) => {
                go("Documents");
                D(id);
                M("");
              }}
              openPaper={(target) => {
                go("Workpapers");
                setPaperStart({ target });
                M("");
              }}
            />
          )}
          {modal === "Engagements" && (
            <>
              {headers
                ?.filter((e) => e.payload.kind === "eng")
                .map((e) => (
                  <button key={e.id} onClick={() => select(e.eng)}>
                    {expired(grants?.get(e.eng))
                      ? "Locked · " + e.eng.slice(0, 8)
                      : label(e)}
                  </button>
                ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget),
                    id = uuid();
                  run(async () => {
                    await save([
                      event(
                        id,
                        {
                          kind: "eng",
                          name: String(f.get("name")),
                          period: String(f.get("period")),
                        },
                        id,
                      ),
                    ]);
                    select(id);
                  });
                }}
              >
                <input name="name" required placeholder="Client name" />
                <input required name="period" placeholder="Reporting period" />
                <button className="primary">
                  <Plus />
                  Create engagement
                </button>
              </form>
              {!locked && grant?.role === "manager" && selected && (
                <TeamPeriod
                  key={eng + ":" + ev.length}
                  events={ev}
                  connection={connect(eng)}
                  run={run}
                  opened={(id, c) => {
                    sessionStorage.setItem("sync" + id, JSON.stringify(c));
                    R(version + 1);
                    select(id);
                    go("Workpapers");
                  }}
                />
              )}
              {!locked && !grant && selected && (
                <details className="group">
                  <summary>Roll forward standalone engagement</summary>
                  <p>
                    Create a new period with draft workpaper titles, procedures
                    and references. Reassess every risk. Prior evidence,
                    results, adjustments, assignments and approvals stay in the
                    original file.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const period = String(
                        new FormData(e.currentTarget).get("next"),
                      );
                      run(async () => {
                        const fields = new FormData(
                          e.target as HTMLFormElement,
                        );
                        const next = fields.has("managed")
                          ? carry(
                              ev,
                              period,
                              context.actor,
                              fields.getAll("template").map(String),
                              String(fields.get("schedule") || ""),
                            )
                          : rollover(ev, period, context.actor);
                        await save(next);
                        select(next[0].eng);
                        go("Workpapers");
                      });
                    }}
                  >
                    <label>
                      New reporting period
                      <input required name="next" />
                    </label>
                    <RolloverChoice key={eng} events={ev} />
                    <button>Create next period</button>
                  </form>
                </details>
              )}
            </>
          )}
          {modal === "Check portable file" && <PortableCheck />}
          {modal === "Import" && (
            <>
              <button onClick={() => M("Check portable file")}>
                Check portable file
              </button>
              <ExcelReview
                events={ev}
                by={context.actor}
                commit={async (changes, expected) => {
                  await save(changes, expected);
                  M("");
                  go("Workpapers");
                }}
              />
              <LayoutPicker events={ev} layout={layout} select={selectLayout} />
              {[
                "CSV or XLSX transactions",
                "PDF invoices",
                "Restore .audit file",
                "Restore encrypted .auditx file",
              ].map((s, i) => (
                <label key={s}>
                  {s}
                  <input
                    type="file"
                    multiple={i === 1}
                    accept={[".csv,.xlsx", ".pdf", ".audit", ".auditx"][i]}
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = "";
                      if (!files.length) return;
                      run(async () => {
                        const f = files[0];
                        if (i === 0) {
                          const rows = await sheet(f);
                          if (rows.length < 2) throw Error("Missing rows");
                          A({
                            rows,
                            name: f.name,
                            map:
                              JSON.parse(
                                localStorage.getItem(
                                  "map" + JSON.stringify(rows[0]),
                                ) || "null",
                              ) ||
                              columns.map((c) =>
                                rows[0].findIndex(
                                  (h) =>
                                    h?.trim().toLowerCase() === c.toLowerCase(),
                                ),
                              ),
                          });
                          M("Map columns");
                          return;
                        }
                        if (i === 1) {
                          const items: Event[] = [];
                          const batch = ocrBatch();
                          try {
                            for (const file of files) {
                              B("Reading " + file.name);
                              const { value, info } = await inspectPdf(
                                file,
                                layout,
                                batch,
                              );
                              if (
                                docs.some((d) => d.hash === value.hash) ||
                                items.some(
                                  (e) =>
                                    e.payload.kind === "doc" &&
                                    e.payload.value.hash === value.hash,
                                )
                              )
                                throw Error("Duplicate PDF: " + file.name);
                              items.push({
                                ...event(eng, { kind: "doc", value }),
                                extensions: { [extractionKey]: info },
                              });
                            }
                          } finally {
                            await batch.close();
                          }
                          await save(items);
                          go("Documents");
                        } else {
                          const items = await restore(
                            i === 3
                              ? await unlockPackage(
                                  f,
                                  document.querySelector<HTMLInputElement>(
                                    "#backup-password",
                                  )?.value || "",
                                )
                              : f,
                          );
                          if (all?.includes(items[0].eng))
                            throw Error(
                              "Engagement already exists. Restore in a fresh profile.",
                            );
                          await save(items);
                          select(items[0].eng);
                        }
                        M("");
                      });
                    }}
                  />
                </label>
              ))}
              <label>
                Passphrase for encrypted backups
                <input
                  id="backup-password"
                  type="password"
                  autoComplete="off"
                />
              </label>
              <p>
                Use synthetic data only. Unlabelled totals default to AUD. Local
                OCR checks image-only pages among the first three. Verify
                suggested types and amounts.
              </p>
            </>
          )}
          {modal === "Map columns" && input && (
            <>
              <label>
                Transaction export preset
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const v = e.target.value as keyof typeof mappings;
                    if (v) A({ ...input, map: preset(v, input.rows[0]) });
                  }}
                >
                  <option disabled value="">
                    Choose a column layout
                  </option>
                  {Object.keys(mappings).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <small>
                Check the suggested columns and confirm one row per transaction.
                Unmapped currencies default to AUD.
              </small>
              {columns.map((c, i) => (
                <label key={c}>
                  {c}
                  <select
                    value={input.map[i]}
                    onChange={(e) =>
                      A({
                        ...input,
                        map: input.map.map((n, j) =>
                          i === j ? Number(e.target.value) : n,
                        ),
                      })
                    }
                  >
                    <option value={-1}>Unmapped</option>
                    {input.rows[0].map((h, j) => (
                      <option key={j} value={j}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <button
                className="primary"
                disabled={[0, 2, 3].some((i) => input.map[i] < 0)}
                onClick={() =>
                  run(async () => {
                    const items = listing(
                      eng,
                      input.name,
                      input.rows,
                      input.map,
                    );
                    saveMap();
                    await save(items);
                    M("");
                    go("Analytics");
                  })
                }
              >
                Import {input.rows.length - 1} records
              </button>
            </>
          )}
          {modal === "Export" && (
            <>
              <p>
                Contains original evidence and audit history. Store these
                unencrypted files securely.
              </p>
              <button onClick={() => M("Check portable file")}>
                Check portable file
              </button>
              <button onClick={() => M("Encrypted backup")}>
                Encrypted backup
              </button>
              <details>
                <summary>Synthetic exercise export</summary>
                <p>
                  For demo data only. Includes the unencrypted evidence pack and
                  a labelled, manually activated exercise code. No automatic
                  alerts.
                </p>
                <button
                  onClick={() =>
                    run(async () => {
                      await download(
                        "Synthetic-evidence.zip",
                        await workbook(ev, true),
                      );
                      M("");
                    })
                  }
                >
                  Download synthetic evidence pack
                </button>
              </details>
              {[
                "Excel evidence pack",
                "Portable audit file",
                "Verified portable 2.0",
              ].map((s, i) => (
                <button
                  key={s}
                  onClick={() =>
                    run(async () => {
                      await download(
                        "Engagement-" +
                          eng +
                          (i === 2 ? "-2.0.audit" : i ? ".audit" : ".zip"),
                        await (i === 2
                          ? archive(true)
                          : i
                            ? archive()
                            : workbook(ev)),
                      );
                      M("");
                    })
                  }
                >
                  {s}
                </button>
              ))}
            </>
          )}
          {modal === "Encrypted backup" && (
            <Password
              button="Save encrypted backup"
              action={async (password) => {
                await download(
                  eng + ".auditx",
                  await protect(await archive(), password),
                );
                M("");
              }}
            />
          )}
          {modal === "Settings" && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  localStorage.setItem(
                    "profile",
                    String(new FormData(e.currentTarget).get("name")),
                  );
                  M("");
                }}
              >
                <label>
                  Local preparer name
                  <input name="name" required defaultValue={profile()} />
                </label>
                <label>
                  Appearance
                  <select
                    value={appearance}
                    onChange={(e) =>
                      setAppearance(e.target.value as Appearance)
                    }
                  >
                    <option value="dark">Charcoal</option>
                    <option value="light">Light</option>
                    <option value="system">Follow system</option>
                  </select>
                </label>
                <p>
                  OpenAudit 0.89.0 · Evaluation build for synthetic data. This
                  name is self-declared.{" "}
                  <a href="/third-party.txt" target="_blank" rel="noreferrer">
                    Third-party notices
                  </a>
                </p>
                <button className="primary">Save</button>
              </form>
              {!locked && (
                <>
                  <button onClick={() => M("Find and navigate")}>
                    Search this engagement
                  </button>
                  <Device eng={eng} connection={connect(eng)} />
                  {appleDesktop && (
                    <label>
                      <input
                        type="checkbox"
                        defaultChecked={
                          localStorage.getItem("oaVision") === "on"
                        }
                        onChange={(e) =>
                          localStorage.setItem(
                            "oaVision",
                            e.target.checked ? "on" : "off",
                          )
                        }
                      />{" "}
                      Use Apple Vision for scanned invoices on this Mac. Check
                      extracted figures against the original.
                    </label>
                  )}
                  <Practice />
                  <button
                    type="button"
                    onClick={() =>
                      download(
                        "OpenAudit-training.html",
                        new TextEncoder().encode(practice),
                      )
                    }
                  >
                    Download offline training
                  </button>
                  <button type="button" onClick={() => M(workspaceTitle)}>
                    {workspaceTitle}
                  </button>
                  <WorkspaceOptions close={() => M("")} />
                  <label>
                    Search shortcut
                    <select
                      defaultValue={localStorage.getItem("finderKey") || "k"}
                      onChange={(e) =>
                        localStorage.setItem("finderKey", e.target.value)
                      }
                    >
                      <option value="k">Ctrl / ⌘ K</option>
                      <option value="j">Ctrl / ⌘ J</option>
                      <option value="off">Disabled</option>
                    </select>
                  </label>
                </>
              )}
              <VaultSettings />
              <DrillSettings />
            </>
          )}
          {modal === "Sync" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  id = String(f.get("id")),
                  c = {
                    url: String(f.get("url")),
                    token: String(f.get("token")),
                  };
                run(async () => {
                  const account = await identity(c);
                  if (
                    account.role === "client" ||
                    !account.engagements.includes(id)
                  )
                    throw Error("No staff access to this engagement");
                  Object.assign(c, {
                    session: uuid(),
                    device: account.device,
                    deviceAdmin: account.deviceAdmin,
                    componentLinks: account.componentLinks,
                    reservations: account.reservations,
                    name: account.name,
                    role: account.role,
                    hardened: account.hardened,
                  });
                  await sync(id, c, undefined, true);
                  if (!(await db.events.where({ eng: id }).count()))
                    throw Error("Engagement not found");
                  sessionStorage.setItem("sync" + id, JSON.stringify(c));
                  R(version + 1);
                  select(id);
                }, "Synchronising…");
              }}
            >
              <OfflineStatus />
              <p>
                Connect this engagement or enter a team engagement ID to
                download it. Local changes and original PDFs upload
                automatically while connected. After connecting, the firm limits
                offline access to this engagement.
                {connect(eng)?.hardened && (
                  <strong>
                    {" "}
                    Hardened server · Encrypted workspace required
                  </strong>
                )}
                {grant && (
                  <>
                    <br />
                    {grant.name} · {grant.role}
                    <br />
                    {expired(grant)
                      ? "Reauthentication required"
                      : "Offline until " +
                        new Date(grant.expires).toLocaleString()}
                  </>
                )}
              </p>
              <label>
                Firm server
                <input
                  type="url"
                  name="url"
                  required
                  defaultValue={
                    grant?.origin || connect(eng)?.url || location.origin
                  }
                />
              </label>
              <label>
                Engagement ID
                <input name="id" required defaultValue={eng} />
              </label>
              <label>
                Access token
                <input type="password" name="token" required />
              </label>
              <ComponentPicker />
              <button className="primary">Connect and sync</button>
              {connect(eng) && (
                <button
                  type="button"
                  onClick={() => {
                    sessionStorage.removeItem("sync" + eng);
                    R(version + 1);
                    M("");
                  }}
                >
                  Disconnect
                </button>
              )}
            </form>
          )}
          {modal === "Review" && row && (
            <>
              <b>
                {row.supplier} · {row.invoice}
              </b>
              {ev
                .filter(
                  (e) =>
                    e.target === row.id &&
                    e.payload.kind !== "row" &&
                    e.payload.kind !== "note",
                )
                .map((e) => (
                  <p key={e.id}>
                    {e.by} · {e.payload.kind}
                    <br />
                    {"text" in e.payload
                      ? e.payload.text
                      : e.payload.kind === "decision"
                        ? e.payload.value.reason
                        : ""}
                  </p>
                ))}
              <Conversations
                events={ev}
                row={row}
                actor={context.actor}
                run={run}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = String(
                    new FormData(e.currentTarget).get("note"),
                  );
                  if (!text.trim()) return;
                  append(
                    (e.nativeEvent as SubmitEvent).submitter?.id === "approve"
                      ? {
                          kind: "review",
                          text,
                          revision: state(row.id).versions[0].id,
                        }
                      : { kind: "note", text },
                    row.id,
                  );
                }}
              >
                <textarea
                  name="note"
                  placeholder="Comment or extent of review"
                  required
                />
                <button disabled={frozen}>Add comment</button>
                {state(row.id).decision &&
                  status(row) !== "Reviewed" &&
                  !!auditIdentity(context.actor) &&
                  auditIdentity(state(row.id).versions[0].by) !==
                    auditIdentity(context.actor) && (
                    <button disabled={frozen} className="primary" id="approve">
                      Approve revision
                    </button>
                  )}
              </form>
            </>
          )}
        </Modal>
      )}
      {busy && (
        <div className="busy" role="status">
          {busy}
          {building && (
            <button onClick={() => exporting.current?.abort()}>
              Cancel export
            </button>
          )}
        </div>
      )}
    </div>
  );
}
function Inspect({
  rank,
  inspect,
  ev,
  row,
  docs,
  info,
  append,
  notes,
  actor,
  readOnly,
}: {
  rank: ReturnType<typeof rankInvoices>;
  inspect: boolean;
  actor: string;
  readOnly: boolean;
  row: Row;
  docs: Doc[];
  ev: Event[];
  info: ReturnType<ReturnType<typeof current>["state"]>;
  append: (p: Event["payload"], target: string, parents: string[]) => unknown;
  notes: () => void;
}) {
  const frozen = readOnly || isFrozen(ev);
  const [allocating, show] = useState(false);
  const allocations = useMemo(() => usage(ev), [ev]);
  const ranked = useMemo(() => rank(row), [row, rank]);
  const [links, K] = useState(info.decision?.links || []),
    [key, D] = useState(links[0]?.doc || ranked[0]?.d.id),
    [reason, N] = useState(""),
    [details, T] = useState(false);
  const candidate = ranked.find((x) => x.d.id === key),
    d = candidate?.d;
  const [region, S] = useState<Box | undefined>(
    links.length ? links[0].region : d?.region,
  );
  function choose(id: string) {
    D(id);
    const link = links.find((l) => l.doc === id);
    S(link ? link.region : docs.find((d) => d.id === id)?.region);
  }
  const others = links.filter((x) => x.doc !== key);
  const pairs = useMemo(() => splitInvoices(row, docs), [row, docs]);
  const combined = d
    ? bridge(row, [
        ...others.flatMap((l) => docs.filter((d) => d.id === l.doc)),
        d,
      ])
    : null;
  const warning =
    candidate?.warning ||
    (ranked.length > 1 &&
    candidate?.score === ranked[1].score &&
    ranked[0].score === candidate.score
      ? "Multiple candidates"
      : "");
  function decide(status: Decision["status"]) {
    if (
      status === "Matched" &&
      d &&
      info.versions.length <= 1 &&
      (info.versions[0]?.extensions?.[allocationKey] ||
        combined?.difference ||
        [...others, { doc: d.id }].some((l) => {
          const source = allocations.byId.get(l.doc);
          return (
            source &&
            [...(allocations.owners.get(source.hash) ?? [])].some(
              (id) => id !== row.id,
            )
          );
        }))
    ) {
      show(true);
      return;
    }
    append(
      {
        kind: "decision",
        value: {
          status,
          reason: reason || "Agreed to invoice",
          links: d ? [...others, { doc: key, region }] : [],
        },
      },
      row.id,
      info.versions.map((v) => v.id),
    );
  }
  return (
    <div className="studioDock" data-inspect={inspect}>
      {allocating && d && !frozen && (
        <Modal title="Allocate payments" close={() => show(false)}>
          <Allocator
            events={ev}
            row={row}
            docs={docs}
            start={[...others, { doc: d.id, region }]}
            by={actor}
            commit={async (changes, expected) => {
              await save(changes, expected);
              show(false);
            }}
          />
        </Modal>
      )}

      <div className="proof">
        <div className="proofBar">
          <h2>Evidence</h2>
          <span className="grow" />
          {d && (
            <button
              title="Keep this invoice linked while adding others"
              aria-pressed={links.some((l) => l.doc === key)}
              onClick={() =>
                K(
                  links.some((l) => l.doc === key)
                    ? others
                    : [...links, { doc: key, region }],
                )
              }
            >
              <Link2 />
              {links.length || "Pin"}
            </button>
          )}
        </div>
        {candidate && d ? (
          <>
            <Viewer
              picker={
                <select
                  aria-label="Choose document"
                  value={key}
                  onChange={(e) => choose(e.target.value)}
                >
                  {ranked.map(({ d, score }) => (
                    <option key={d.id} value={d.id}>
                      {d.name} · {score}/100
                    </option>
                  ))}
                </select>
              }
              key={key}
              doc={d}
              region={region}
              set={
                frozen
                  ? undefined
                  : (b) => {
                      S(b);
                      if (links.some((l) => l.doc === key))
                        K([...others, { doc: key, region: b }]);
                    }
              }
            />

            <Filmstrip ranked={ranked} current={candidate} choose={choose} />
          </>
        ) : (
          <div className="empty">Import invoice PDFs to compare evidence.</div>
        )}
      </div>
      <div className="matchInspector">
        <div className="inspectorBar">
          <SlidersHorizontal />
          <h2>Match inspector</h2>
        </div>
        <div className="inspection">
          {allocations.problems.has(row.id) && (
            <p role="alert">
              Check conflicting invoice allocations before clearance.
            </p>
          )}
          {info.versions[0]?.extensions?.[allocationKey] !== undefined && (
            <small>
              Allocated payment · Open Allocate to check the saved split.
            </small>
          )}

          {candidate && d && (
            <>
              <button
                className="score"
                data-caution={!!warning || candidate.score < 90}
                aria-expanded={details}
                onClick={() => T(!details)}
              >
                <strong>
                  {candidate.score}
                  <small>/100</small>
                </strong>
                {warning ||
                  (candidate.score >= 90
                    ? "Strong suggestion"
                    : candidate.score >= 65
                      ? "Possible match"
                      : "Check evidence")}
                <span className="grow" />
                <ChevronDown />
              </button>
              <div className="scoreTrack" aria-hidden="true">
                <div style={{ width: candidate.score + "%" }} />
              </div>
              {details && (
                <p className="matchDetail">
                  {candidate.checks
                    .map(
                      ([name, ok, w]) =>
                        (ok ? "✓ " : "✗ ") + name + " (" + w + ")",
                    )
                    .join(" · ")}
                  <br />
                  {d.supplier} · {d.invoice} · {d.date} · {d.currency}{" "}
                  {d.currency && money(d.cents)}
                  <br />
                  Pinned invoices and the current PDF will be saved.
                  <br />
                  {combined ? (
                    <>
                      Combined {money(combined.total)} · Transaction less
                      evidence {money(combined.difference)}
                      {combined.credit ? " · Includes credit" : ""}
                    </>
                  ) : (
                    "Verify currencies and check for repeated evidence."
                  )}
                  {pairs.map(([first, second]) => (
                    <button
                      key={first.id + second.id}
                      className="doc"
                      disabled={frozen}
                      onClick={() => {
                        K([
                          { doc: first.id, region: first.region },
                          { doc: second.id, region: second.region },
                        ]);
                        D(first.id);
                        S(first.region);
                      }}
                    >
                      Replace pins with {first.name} + {second.name}
                    </button>
                  ))}
                </p>
              )}
              <Fields row={row} candidate={candidate} />
            </>
          )}
          <div className="inspectorActions">
            {" "}
            {d && (
              <button
                disabled={frozen || info.versions.length > 1}
                onClick={() => show(true)}
              >
                <Split /> Allocate
              </button>
            )}
            <button title="Review and comments" onClick={notes}>
              <MessageSquare />
              Review
            </button>
          </div>
          {info.versions.length > 1 && (
            <div className="conflict">
              Reconcile both decisions before saving.
              {info.versions.map((e) => (
                <details key={e.id}>
                  <summary>
                    {e.by} ·{" "}
                    {e.payload.kind === "decision" && e.payload.value.status}
                  </summary>
                  {e.payload.kind === "decision" && (
                    <>
                      <p>{e.payload.value.reason}</p>
                      <p>
                        {e.payload.value.links
                          .map(
                            (l) =>
                              docs.find((d) => d.id === l.doc)?.name ?? l.doc,
                          )
                          .join(" · ")}
                      </p>
                      <button
                        disabled={frozen}
                        onClick={() => {
                          if (e.payload.kind !== "decision") return;
                          const links = e.payload.value.links;
                          K(links);
                          if (links.length) {
                            D(links[0].doc);
                            S(links[0].region);
                          }
                          N("");
                        }}
                      >
                        Use these links for reconciliation
                      </button>
                    </>
                  )}
                </details>
              ))}
            </div>
          )}
        </div>
        <div className="decisionArea">
          <label>
            Decision note
            <input
              placeholder={info.decision?.reason || "Decision note"}
              aria-label="Decision note"
              disabled={frozen}
              value={reason}
              onChange={(e) => N(e.target.value)}
            />
          </label>
          <footer>
            <button
              disabled={frozen || !reason.trim()}
              onClick={() => decide("Exception")}
            >
              <TriangleAlert />
              Flag
            </button>
            <button
              disabled={frozen || !reason.trim() || !d}
              onClick={() => decide("Rejected")}
            >
              Reject
            </button>
            <span className="grow" />
            <button
              className="primary"
              disabled={
                frozen ||
                !d ||
                !!(
                  (warning ||
                    info.versions.length > 1 ||
                    others.length ||
                    candidate!.score < 90) &&
                  !reason.trim()
                )
              }
              onClick={() => decide("Matched")}
            >
              <Check />
              {info.decision ? "Update match" : "Accept match"}
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
function render(win?: WindowsUI) {
  const content = location.hash.startsWith("#exercise/") ? (
    <main className="exercisePage">
      <Exercise initial={location.hash.slice(10)} />
      <a href="/" target="_blank" rel="noreferrer">
        Open workspace
      </a>
    </main>
  ) : location.hash === "#client" ? (
    <Client />
  ) : (
    <Gate>
      <App win={win} />
    </Gate>
  );
  root.render(win ? <win.Theme>{content}</win.Theme> : content);
}
if (windows) import("./windows").then(render, () => render());
else render();

function Practice() {
  const [active, start] = useState(false);
  return (
    <section>
      <button
        type="button"
        aria-expanded={active}
        onClick={() => start(!active)}
      >
        {active ? "Close and erase practice" : "Start synthetic training"}
      </button>
      {active && (
        <iframe
          title="Synthetic audit training"
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          style={{ width: "100%", height: "65vh", border: "none" }}
          srcDoc={practice}
        />
      )}
    </section>
  );
}
