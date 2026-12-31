import appIcon from "../src-tauri/icons/64x64.png";
import { useEffect, useState, type ReactNode } from "react";
import { FluentProvider } from "@fluentui/react-provider";
import { webLightTheme, webDarkTheme } from "@fluentui/react-theme";
import { Toolbar, ToolbarButton } from "@fluentui/react-toolbar";
import { Archive20Regular } from "@fluentui/react-icons/svg/archive";
import { PeopleCommunity20Regular } from "@fluentui/react-icons/svg/people-community";
import { Briefcase20Regular } from "@fluentui/react-icons/svg/briefcase";
import { Gavel20Regular } from "@fluentui/react-icons/svg/gavel";
import { DocumentSignature20Regular } from "@fluentui/react-icons/svg/document-signature";
import { PeopleLink20Regular } from "@fluentui/react-icons/svg/people-link";
import { Organization20Regular } from "@fluentui/react-icons/svg/organization";
import { Building20Regular } from "@fluentui/react-icons/svg/building";
import { PersonShield20Regular } from "@fluentui/react-icons/svg/person-shield";
import { Button } from "@fluentui/react-button";
import { SearchBox } from "@fluentui/react-search";
import { sections, type Controls, type Destination } from "./desktop";
import "./windows.css";
import { Table20Regular as Table } from "@fluentui/react-icons/svg/table";
import { DocumentMultiple20Regular as DocumentMultiple } from "@fluentui/react-icons/svg/document-multiple";
import { MailInbox20Regular as MailInbox } from "@fluentui/react-icons/svg/mail-inbox";
import { Mail20Regular as Mail } from "@fluentui/react-icons/svg/mail";
import { Warning20Regular as Warning } from "@fluentui/react-icons/svg/warning";
import { ClipboardCheckmark20Regular as ClipboardCheckmark } from "@fluentui/react-icons/svg/clipboard-checkmark";
import { DataTrending20Regular as DataTrending } from "@fluentui/react-icons/svg/data-trending";
import { TableSimple20Regular as TableSimple } from "@fluentui/react-icons/svg/table-simple";
import { TaskListSquareLtr20Regular as TaskListSquareLtr } from "@fluentui/react-icons/svg/task-list-square-ltr";
import { Search20Regular as Search } from "@fluentui/react-icons/svg/search";
import { BookOpen20Regular as BookOpen } from "@fluentui/react-icons/svg/book-open";
import { ShieldError20Regular as ShieldError } from "@fluentui/react-icons/svg/shield-error";
import { DocumentText20Regular as DocumentText } from "@fluentui/react-icons/svg/document-text";
import { Calculator20Regular as Calculator } from "@fluentui/react-icons/svg/calculator";
import { Scales20Regular as Scales } from "@fluentui/react-icons/svg/scales";
import { CalendarCheckmark20Regular as CalendarCheckmark } from "@fluentui/react-icons/svg/calendar-checkmark";
import { DocumentBulletList20Regular as DocumentBulletList } from "@fluentui/react-icons/svg/document-bullet-list";
import { ShieldCheckmark20Regular as ShieldCheckmark } from "@fluentui/react-icons/svg/shield-checkmark";
import { History20Regular as History } from "@fluentui/react-icons/svg/history";
import { PanelLeft20Regular as PanelLeft } from "@fluentui/react-icons/svg/panel-left";
import { FolderOpen20Regular as FolderOpen } from "@fluentui/react-icons/svg/folder-open";
import { ChevronDown20Regular as ChevronDown } from "@fluentui/react-icons/svg/chevron-down";
import { ArrowDownload20Regular as ArrowDownload } from "@fluentui/react-icons/svg/arrow-download";
import { ArrowUpload20Regular as ArrowUpload } from "@fluentui/react-icons/svg/arrow-upload";
import { Settings20Regular as Settings } from "@fluentui/react-icons/svg/settings";
import { LockClosed20Regular as LockClosed } from "@fluentui/react-icons/svg/lock-closed";
import { Cloud20Regular as Cloud } from "@fluentui/react-icons/svg/cloud";
import { HardDrive20Regular as HardDrive } from "@fluentui/react-icons/svg/hard-drive";
import { Layer20Regular as Layer } from "@fluentui/react-icons/svg/layer";
const icons: Record<Destination, typeof Table> = {
  Workbench: Table,
  Documents: DocumentMultiple,
  Requests: MailInbox,
  Confirmations: Mail,
  Exceptions: Warning,
  Reviews: ClipboardCheckmark,
  Analytics: DataTrending,
  "Lead schedules": TableSimple,
  Sampling: TaskListSquareLtr,
  Research: Search,
  Planning: BookOpen,
  Risks: ShieldError,
  Workpapers: DocumentText,
  "Service organisations": Organization20Regular,
  "Analytical procedures": Calculator,
  Governance: PeopleCommunity20Regular,
  "Litigation and claims": Briefcase20Regular,
  "Laws and regulations": Gavel20Regular,
  Representations: DocumentSignature20Regular,
  "Related parties": PeopleLink20Regular,
  "Group audit": Organization20Regular,
  Estimates: Calculator,
  Misstatements: Scales,
  Finalisation: CalendarCheckmark,
  Reporting: DocumentBulletList,
  Quality: PersonShield20Regular,
  "Firm quality": Building20Regular,
  Completion: ShieldCheckmark,
  "File assembly": Archive20Regular,
  Activity: History,
};
const scheme = matchMedia("(prefers-color-scheme: dark)");
export function Theme({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(scheme.matches);
  useEffect(() => {
    const change = () => setDark(scheme.matches);
    scheme.addEventListener("change", change);
    return () => scheme.removeEventListener("change", change);
  }, []);
  return (
    <FluentProvider
      className="windows"
      theme={dark ? webDarkTheme : webLightTheme}
    >
      {children}
    </FluentProvider>
  );
}
export function Sidebar({ state: s, send }: Controls) {
  const [query, filter] = useState("");
  useEffect(() => filter(""), [s.view, s.side]);
  const matches = sections
    .map((group) => ({
      ...group,
      items: group.items.filter(([label]) =>
        label.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((group) => group.items.length);
  if (!s.side) return null;
  return (
    <aside
      aria-label="Workspace"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (query) filter("");
          else send("Toggle");
        }
      }}
    >
      <header>
        <img src={appIcon} alt="" width="28" height="28" />{" "}
        OpenAudit
        <Button
          appearance="subtle"
          icon={<PanelLeft />}
          aria-label="Hide sidebar"
          title="Hide sidebar"
          onClick={() => send("Toggle")}
        />
      </header>
      <Button
        appearance="subtle"
        className="winClient"
        icon={<FolderOpen />}
        onClick={() => send("Engagements")}
      >
        <span>
          {s.engagement}
          <small>{s.period}</small>
        </span>
        <ChevronDown />
      </Button>
      <SearchBox
        className="winSearch"
        aria-label="Find a tool"
        placeholder="Find a tool"
        value={query}
        onChange={(_, v) => filter(v.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches.length) {
            send(matches[0].items[0][0]);
            filter("");
          }
        }}
      />
      <nav aria-label="Audit tools">
        {matches.map((group) => (
          <div key={group.title}>
            <h4>{group.title}</h4>
            {group.items.map(([name]) => {
              const Icon = icons[name];
              return (
                <Button
                  key={name}
                  icon={<Icon />}
                  appearance="subtle"
                  aria-current={s.view === name ? "page" : undefined}
                  onClick={() => {
                    send(name);
                    filter("");
                  }}
                >
                  {name}
                  {name === "Exceptions" && s.exceptions > 0 && (
                    <em>{s.exceptions}</em>
                  )}
                </Button>
              );
            })}
          </div>
        ))}
        {!matches.length && <p role="status">No tools found</p>}
      </nav>
      <div className="winStatus">
        <Button
          appearance="subtle"
          icon={s.sync === "Local workspace" ? <HardDrive /> : <Cloud />}
          onClick={() => send("Sync")}
        >
          {s.sync}
        </Button>
        {s.vault && (
          <Button
            appearance="subtle"
            icon={<LockClosed />}
            onClick={() => send("Lock")}
            aria-label="Lock workspace"
            title="Lock workspace"
          />
        )}
        <Button
          appearance="subtle"
          icon={<Settings />}
          aria-label="Settings"
          title="Settings"
          onClick={() => send("Settings")}
        />
      </div>
    </aside>
  );
}
export function CommandBar({ state: s, send }: Controls) {
  return (
    <header className="winBar">
      {!s.side && (
        <Button
          appearance="subtle"
          aria-label="Show sidebar"
          title="Show sidebar"
          icon={<PanelLeft />}
          onClick={() => send("Toggle")}
        />
      )}
      <strong>{s.title}</strong>
      <Toolbar aria-label="Engagement files">
        <ToolbarButton
          icon={<Layer />}
          onClick={() => send("Workspace")}
          aria-label="Workspaces and shortcuts"
          title="Workspaces and shortcuts (F1)"
        />
        <ToolbarButton
          icon={<ArrowDownload />}
          onClick={() => send("Import")}
          disabled={!s.canImport}
          aria-label="Import"
          title="Import"
        >
          <span>Import</span>
        </ToolbarButton>
        <ToolbarButton
          icon={<ArrowUpload />}
          onClick={() => send("Export")}
          disabled={!s.canExport}
          aria-label="Export"
          title="Export"
        >
          <span>Export</span>
        </ToolbarButton>
      </Toolbar>
    </header>
  );
}
