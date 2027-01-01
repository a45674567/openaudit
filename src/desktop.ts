import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

import { toolGroups } from "./workflows";
export { destinations, type Destination } from "./workflows";
export type Shell = {
  appearance: import("./appearance").Appearance;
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
  const payload = mac
    ? JSON.stringify({ ...state, sections: toolGroups(state.view) })
    : "";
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
