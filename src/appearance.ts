import { useSyncExternalStore } from "react";
export type Appearance = "dark" | "light" | "system";
const key = "openaudit-appearance";
const system = matchMedia("(prefers-color-scheme: dark)");
function read(): Appearance {
  const v = localStorage.getItem(key);
  return v === "system" || v === "light" ? v : "dark";
}
const mode = () => (read() === "system" ? system.matches : read() === "dark");
function update() {
  document.documentElement.dataset.appearance = read();
  window.dispatchEvent(new Event("openaudit-appearance"));
}
function subscribe(notify: () => void) {
  window.addEventListener("openaudit-appearance", notify);
  return () => window.removeEventListener("openaudit-appearance", notify);
}
export function setAppearance(value: Appearance) {
  localStorage.setItem(key, value);
  update();
}
export function useAppearance() {
  return {
    appearance: useSyncExternalStore(subscribe, read),
    dark: useSyncExternalStore(subscribe, mode),
  };
}
window.addEventListener("storage", (e) => {
  if (!e.key || e.key === key) update();
});
system.addEventListener("change", update);
update();
