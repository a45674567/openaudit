import { vaultHeaders, vaultMessage, readFirm, writeFirm } from "./store";
import { readJournal, appendEntry, type Entry, type FirmRole } from "./firm";
import { z } from "zod";

export type Session = {
  origin: string;
  firm: string;
  name: string;
  token: string;
};
export type Workspace = {
  entries: Entry[];
  cursor: number;
  expires?: number;
  role?: FirmRole;
};
const key = (s: Session | null) =>
  s ? JSON.stringify([s.origin, s.firm, s.name]) : "local";
export const locked = (w: Workspace) =>
  w.expires !== undefined && w.expires <= Date.now();
export async function loadFirm(s: Session | null) {
  const stored = await readFirm(key(s));
  const w: Workspace = stored?.value ?? {
    entries: [],
    cursor: 0,
    expires: s ? 0 : undefined,
  };
  return { rev: stored?.rev, w };
}
export async function record(s: Session | null, raw: unknown) {
  const { rev, w } = await loadFirm(s);
  if (locked(w)) throw Error("Reconnect to the firm first.");
  const entry = appendEntry(w.entries, raw, w.role);
  if (s && entry.by !== s.name) throw Error("Wrong account.");
  if (s && w.entries.length - w.cursor >= 256)
    throw Error("Sync the 256 pending firm revisions before adding more.");
  w.entries.push(entry);
  if (
    w.entries.length > 10000 ||
    new Blob([JSON.stringify(w.entries)]).size > 20000000
  )
    throw Error("Firm workspace limit reached. Back up before continuing.");
  await writeFirm(key(s), rev, w);
}
const reply = z.object({
  firm: z.string(),
  name: z.string(),
  role: z.enum(["director", "officer"]),
  expires: z.number().positive(),
  entries: z.array(z.unknown()),
});
async function exchange(s: Session, cursor: number, entries: Entry[]) {
  const r = await fetch(s.origin + "/api/firm", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      ...vaultHeaders(),
      Authorization: "Bearer " + s.token,
    },
    body: JSON.stringify({
      firm: s.firm,
      methodologies: true,
      methodologyPeriods: true,
      cursor,
      last: entries[cursor - 1]?.id ?? null,
      pending: entries.slice(cursor, cursor + 256),
    }),
  });
  if (r.status === 426)
    throw Error("Update OpenAudit to sync the firm methodology library.");
  if (r.status === 428) throw Error(vaultMessage);
  if (r.status === 403) return null;
  if (!r.ok)
    throw Error("Firm sync rejected (" + r.status + "). Local edits retained.");
  const result = reply.parse(await r.json());
  if (result.firm !== s.firm || (s.name && result.name !== s.name))
    throw Error("Firm account changed.");
  return { ...result, entries: readJournal(result.entries) };
}
export async function connectFirm(url: string, firm: string, token: string) {
  const u = new URL(url);
  if (
    u.protocol !== "https:" &&
    !(u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname))
  )
    throw Error("Use HTTPS or a local test server.");
  const s = { origin: u.origin, firm, name: "", token };
  const response = await exchange(s, 0, []);
  if (!response) throw Error("Check your firm ID and quality permissions.");
  s.name = response.name;
  await syncFirm(s);
  return s;
}
export async function syncFirm(s: Session) {
  const { rev, w } = await loadFirm(s);
  const result = await exchange(s, w.cursor, w.entries);
  if (!result) {
    const current = await loadFirm(s);
    await writeFirm(key(s), current.rev, { ...current.w, expires: 0 });
    throw Error("Firm access denied. Reconnect to verify your account.");
  }
  const { entries, expires, role } = result;
  // Keep edits made during the request. Retry after a concurrent tab writes,
  // using idempotent IDs if the server already accepted the first attempt.
  const local = await loadFirm(s);
  if (
    local.w.cursor !== w.cursor ||
    (local.rev !== rev && local.w.expires !== w.expires)
  )
    return;
  if (
    w.entries
      .slice(0, w.cursor)
      .some((e, i) => JSON.stringify(entries[i]) !== JSON.stringify(e))
  )
    throw Error("Firm history changed. Check the server backup.");
  const accepted = new Map(entries.map((e) => [e.id, JSON.stringify(e)]));
  if (
    !w.entries
      .slice(w.cursor)
      .every((e) => accepted.get(e.id) === JSON.stringify(e))
  )
    throw Error("Missing firm acknowledgement. Local edits retained.");
  const next = {
    expires,
    role,
    cursor: entries.length,
    entries: [...entries, ...local.w.entries.slice(w.entries.length)],
  };
  if (
    local.w.entries.length === entries.length &&
    local.w.cursor === entries.length &&
    local.w.role === role &&
    local.w.expires! > Date.now() + 60000 &&
    expires - local.w.expires! < 30000
  )
    return;
  await writeFirm(key(s), local.rev, next);
}
export function backup(entries: Entry[]) {
  return JSON.stringify({ format: "OpenAudit Firm 1", entries }, null, 2);
}
export async function restoreFirm(file: File) {
  if (file.size > 50000000) throw Error("Backup exceeds 50 MB.");
  const raw = JSON.parse(await file.text());
  if (raw.format !== "OpenAudit Firm 1")
    throw Error("Select an OpenAudit firm backup.");
  const entries = readJournal(raw.entries);
  const { rev, w } = await loadFirm(null);
  if (w.entries.length)
    throw Error("Restore into an empty standalone workspace.");
  await writeFirm("local", rev, { entries, cursor: 0 });
}
