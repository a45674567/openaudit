import type { Event } from "./core";
export function portableCopy(
  events: Event[],
  verified: boolean,
  signal: AbortSignal,
) {
  const worker = new Worker(new URL("./archive-worker.ts", import.meta.url), {
    type: "module",
  });
  const cancelled = () =>
    new DOMException("Portable export cancelled", "AbortError");
  let stop: () => void;
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    stop = () => reject(cancelled());
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    worker.onmessage = ({ data }) =>
      data.error ? reject(Error(data.error)) : resolve(data.result);
    worker.onerror = () =>
      reject(
        Error("Portable export failed. Retry from the current workspace."),
      );
    worker.postMessage({ events, verified });
  }).finally(() => {
    signal.removeEventListener("abort", stop);
    worker.terminate();
  });
}
