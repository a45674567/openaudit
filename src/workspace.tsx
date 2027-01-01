import { useEffect, useState, type KeyboardEvent as ReactKey } from "react";
import { invoke } from "@tauri-apps/api/core";

export const companion = location.hash === "#companion";
export const windowSelection = companion ? sessionStorage : localStorage;
export const workspaceTitle = "Workspaces and shortcuts";

// Keep one stop per visible pane, even when the sidebar contains grouped tools.
function panes() {
  const screen = document.querySelector(".app");
  if (!screen) return [];
  const stops: HTMLElement[] = [];
  for (const selector of [
    ":scope > aside",
    ":scope > main > header",
    ":scope > main > .workflowArea > .split > section",
    ":scope > main > .workflowArea > .content",
    ":scope > main > .workflowArea > .workflowInspector",
    ":scope > main > .workflowArea > .gate",
  ]) {
    for (const zone of screen.querySelectorAll<HTMLElement>(selector)) {
      if (!zone.getClientRects().length || zone.closest("[inert]")) continue;
      const buttons = Array.from(
        zone.querySelectorAll<HTMLElement>("button:not(:disabled)"),
      ).filter((b) => b.getClientRects().length);
      const anchor = zone.matches("header,aside")
        ? (buttons.find((b) =>
            b.matches("[aria-current=true],[aria-current=page]"),
          ) ?? buttons[0])
        : zone;
      if (anchor) stops.push(anchor);
    }
  }
  return stops;
}
export function switchPane(back: boolean) {
  const stops = panes();
  if (!stops.length) return;
  const current = stops.findIndex((s) =>
    (s.closest("aside,header") ?? s).contains(document.activeElement),
  );
  const i =
    current === -1
      ? back
        ? stops.length - 1
        : 0
      : (current + (back ? -1 : 1) + stops.length) % stops.length;
  stops[i].focus();
}
export function focusAfterChange(selector: string) {
  requestAnimationFrame(() => {
    if (document.querySelector("dialog[open]")) return;
    const element = document.querySelector<HTMLElement>(selector);
    if (element?.getClientRects().length && !element.closest("[inert]"))
      element.focus();
  });
}
// Browsing a list never selects a new item or clears a draft. Enter activates it.
export function browseList(e: ReactKey<HTMLDivElement>) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>(":scope > button"),
  );
  const i = items.indexOf(e.target as HTMLButtonElement);
  if (i < 0) return;
  const next: Record<string, number> = {
    Home: 0,
    End: items.length - 1,
    ArrowDown: Math.min(items.length - 1, i + 1),
    ArrowUp: Math.max(0, i - 1),
  };
  if (!Object.hasOwn(next, e.key)) return;
  e.preventDefault();
  items[next[e.key]].focus();
}
export function workspaceKeys() {
  return (
    <dl className="workspaceKeys">
      <dt>Workspace help</dt>
      <dd>F1</dd>
      <dt>Next pane</dt>
      <dd>F6</dd>
      <dt>Previous pane</dt>
      <dd>Shift + F6</dd>
      <dt>Find and navigate</dt>
      <dd>
        {/Macintosh/.test(navigator.userAgent) ? "⌘" : "Ctrl"} +{" "}
        {(localStorage.getItem("finderKey") || "k").toUpperCase()}
      </dd>
      <dt>Browse records</dt>
      <dd>↑ ↓ Home End</dd>
      <dt>Open focused record</dt>
      <dd>Enter</dd>
      <dt>Close dialog</dt>
      <dd>Esc</dd>
    </dl>
  );
}
export function WorkspaceOptions({ close }: { close: () => void }) {
  const [displays, update] = useState<[string, string][]>([]),
    [display, select] = useState(""),
    [error, warn] = useState(""),
    [opening, busy] = useState(false);
  const desktop = "__TAURI_INTERNALS__" in window;
  async function refresh() {
    try {
      const options = await invoke<[string, string][]>("workspace_displays");
      update(options);
      select("");
      warn("");
    } catch {
      warn("Display information unavailable. Use automatic placement.");
    }
  }
  useEffect(() => {
    if (desktop && !companion) void refresh();
  }, []);
  if (companion)
    return (
      <p>
        This is the second workspace. Use the main window to move it to another
        display.
      </p>
    );
  return (
    <>
      <p>
        Compare saved work in another window. Both windows share local records.
        Save edits before switching. Unlock and connect separately where needed.
      </p>
      {desktop && (
        <>
          <label>
            Second workspace display
            <select value={display} onChange={(e) => select(e.target.value)}>
              <option value="">Automatic · keep current position</option>
              <option value="here">Bring to this display</option>
              {displays.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={opening} onClick={refresh}>
            Refresh displays
          </button>
        </>
      )}
      {!desktop && (
        <p>
          Allow pop-ups and move the new window using your browser or system
          window controls.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        className="primary"
        disabled={opening}
        onClick={async () => {
          busy(true);
          warn("");
          try {
            if (desktop)
              await invoke("companion", { display: display || null });
            else
              window.open(
                location.origin + location.pathname + "#companion",
                "_blank",
                "noopener,noreferrer,popup",
              );
            close();
          } catch {
            warn(
              "Could not position the second workspace. Refresh displays or try automatic placement.",
            );
          } finally {
            busy(false);
          }
        }}
      >
        Open second workspace
      </button>
    </>
  );
}
