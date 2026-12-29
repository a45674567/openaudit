import JSZip from "jszip";
import { z } from "zod";

export function parseMarker(value: string) {
  const type = value.split("-")[0];
  if (
    !["request", "evidence"].includes(type) ||
    !z.uuidv4().safeParse(value.slice(type.length + 1)).success ||
    value !== value.toLowerCase()
  )
    throw Error("Enter the synthetic exercise code from the pack.");
  return type;
}
export function insertMarker(zip: JSZip, marker: string, origin: string) {
  const type = parseMarker(marker);
  const address =
    /^https?:\/\/[a-zA-Z0-9.:\[\]-]+$/.test(origin) &&
    !origin.includes("tauri.localhost")
      ? origin + "/#exercise/" + marker
      : "";
  const card = [
    "SYNTHETIC SECURITY EXERCISE ONLY",
    "Opening this file does nothing. Activate only during an authorised demonstration.",
    "In OpenAudit, choose Settings → Synthetic security exercise and enter the code.",
    marker,
    address,
    "Never supply a name, password or engagement details.",
  ].join("\n");
  zip.file("SYNTHETIC-EXERCISE.txt", card);
  if (type === "request")
    zip.file(
      "Synthetic requests.txt",
      "Synthetic training checklist\n1. Example loan agreement\n2. Example supplier invoice\nDo not supply real documents.",
    );
}
export async function exercisePack(marker: string, origin: string) {
  const zip = new JSZip();
  insertMarker(zip, marker, origin);
  return zip.generateAsync({ type: "uint8array" });
}
export async function deliver(marker: string, enabled: boolean, send = fetch) {
  parseMarker(marker);
  if (!enabled) return false;
  for (let n = 0; n < 3; n++) {
    try {
      const res = await send("/exercise/events/" + marker, {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(4000),
        headers: { "X-OpenAudit-Exercise": "synthetic" },
      });
      if (res.status === 204) return true;
      if (res.status < 500 && res.status !== 429) return false;
    } catch {
      return false;
    }
    if (n < 2) await new Promise((done) => setTimeout(done, 250 * 2 ** n));
  }
  return false;
}
