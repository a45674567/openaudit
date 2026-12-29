import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

// The same labels drive native navigation, the Windows pane and the web fallback.
export const sections = [
  {
    title: "Evidence",
    items: [
      ["Workbench", "rectangle.split.2x1"],
      ["Documents", "doc.on.doc"],
      ["Requests", "tray"],
      ["Confirmations", "envelope"],
      ["Exceptions", "exclamationmark.triangle"],
      ["Reviews", "checklist"],
    ],
  },
  {
    title: "Analysis",
    items: [
      ["Analytical procedures", "chart.line.uptrend.xyaxis"],
      ["Analytics", "chart.bar"],
      ["Lead schedules", "tablecells"],
      ["Sampling", "list.number"],
      ["Research", "magnifyingglass"],
    ],
  },
  {
    title: "Engagement",
    items: [
      ["Planning", "book"],
      ["Risks", "exclamationmark.shield"],
      ["Workpapers", "doc.text"],
      ["Laws and regulations", "building.columns"],
      ["Litigation and claims", "briefcase"],
      ["Related parties", "person.2.circle"],
      ["Group audit", "square.stack.3d.up"],
      ["Estimates", "function"],
      ["Misstatements", "plusminus"],
      ["Finalisation", "calendar"],
      ["Representations", "signature"],
      ["Service organisations", "building.2.crop.circle"],
      ["Governance", "person.3"],
      ["Reporting", "doc.richtext"],
      ["Quality", "person.2.fill"],
      ["Completion", "checkmark.seal"],
      ["File assembly", "archivebox"],
      ["Activity", "clock.arrow.circlepath"],
    ],
  },
  { title: "Firm", items: [["Firm quality", "building.2"]] },
] as const;

export type Destination = (typeof sections)[number]["items"][number][0];
export const destinations = new Set<string>(
  sections.flatMap((s) => s.items.map(([name]) => name)),
);
export type Shell = {
  view: string;
  title: string;
  engagement: string;
  period: string;
  sync: string;
  exceptions: number;
  side: boolean;
  canImport: boolean;
  canExport: boolean;
  blocked: boolean;
  vault: boolean;
};
export type Controls = { state: Shell; send: (action: string) => void };
export const windows = /Windows NT/.test(navigator.userAgent);
const mac =
  location.hash !== "#companion" &&
  "__TAURI_INTERNALS__" in window &&
  /Macintosh/.test(navigator.userAgent);

// Send only visible shell metadata to Swift. The web view keeps the engagement
// data and authorises every action, even if a native control is out of date.
export function useMacShell({ state, send }: Controls) {
  const [ready, setReady] = useState(false);
  const action = useRef(send);
  action.current = send;
  const payload = mac ? JSON.stringify({ ...state, sections }) : "";
  useEffect(() => {
    if (!mac) return;
    const receive = (e: Event) => {
      const name = (e as CustomEvent).detail;
      if (name === "ready") setReady(true);
      else if (name === "fallback") setReady(false);
      else if (typeof name === "string") action.current(name);
    };
    window.addEventListener("openaudit-shell", receive);
    return () => window.removeEventListener("openaudit-shell", receive);
  }, []);
  useEffect(() => {
    if (mac)
      void invoke("mac_shell", { state: payload }).catch(() => setReady(false));
  }, [payload]);
  return ready;
}
