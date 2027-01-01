import { specialistEvent } from "./specialist-review";
import { assessed } from "./disclosure-impact";
import { comparativeEvent, comparativeRecord } from "./comparative-review";
import { wordEvent, returnRecord } from "./returned";
import { digitalRecord } from "./digital-review";
import {
  programmeKey,
  programmeInfo,
  touchesProgramme,
  validateProgrammes,
} from "./programme";
import { permanent, instruction, type Instruction } from "./rollover";
import { filingId } from "./filing-schema";
import { verifyFiling } from "./filing";
import { canRecordQuality } from "./quality";
import { stage, receive, type Part, type Grant } from "./transfer";
import Dexie, { type Table } from "dexie";
import { event, eventSchema, uuid, type Event } from "./core";
import { extractionKey } from "./extraction";
import { demoPDF, inspectPdf, ocrBatch } from "./pdf";
import { salt, seal, unseal, derive } from "./protection";
type Sealed = { eng: string; id: string; data: Uint8Array<ArrayBuffer> };
import { bytes, encode, hash } from "./bytes";
type Stored =
  | Event
  | Sealed
  | {
      id: string;
      eng: string;
      ref: string;
      length: number;
      record: Event | Sealed;
    };
type Binary = { id: string; data: Uint8Array<ArrayBuffer> };
type Config = {
  id: string;
  salt: Uint8Array<ArrayBuffer>;
  check: Uint8Array<ArrayBuffer>;
};
let key: CryptoKey | undefined;
export const isUnlocked = () => !!key;
export const vaultHeaders = (): Record<string, string> =>
  key ? { "X-OpenAudit-Vault": "unlocked" } : {};
export const vaultMessage =
  "This firm requires an encrypted workspace. Enable or unlock the local vault in Settings before connecting.";
export const db = new Dexie("openaudit") as Dexie & {
  events: Table<Stored, string>;
  blobs: Table<Binary, string>;
  search: Table<Binary & { at: number }, string>;
  roots: Table<{ eng: string; id: string }, string>;
  config: Table<Config, string>;
  firms: Table<
    { id: string; rev: string; data: string | Uint8Array<ArrayBuffer> },
    string
  >;
  parts: Table<Part, string>;
  grants: Table<Grant, string>;
  receipts: Table<{ id: string; actor: string }, string>;
  outbox: Table<{ id: string; eng: string; held?: boolean }, string>;
};
db.version(1).stores({ events: "id,eng", outbox: "id,eng" });
db.version(2).stores({ config: "id" });
db.version(3).stores({ receipts: "id" });
db.version(4).stores({ grants: "eng", parts: "id" });
db.version(5).stores({ firms: "id" });
// Inline records from previous versions remain readable without rewriting a vault.
db.version(6).stores({ blobs: "id", roots: "eng", search: "id,at" });
export async function readFirm(id: string) {
  const record = await db.firms.get(id);
  if (!record) return;
  const { data, rev } = record;
  if (typeof data === "string") return { rev, value: JSON.parse(data) };
  if (!key) throw Error("Workspace locked");
  return {
    rev,
    value: JSON.parse(
      new TextDecoder().decode(await unseal(key, "firm/" + id, data)),
    ),
  };
}
export async function writeFirm(
  id: string,
  previous: string | undefined,
  value: unknown,
) {
  const text = JSON.stringify(value);
  const data = key
    ? await seal(key, "firm/" + id, new TextEncoder().encode(text))
    : text;
  await db.transaction("rw", db.firms, db.config, async () => {
    await checkVault();
    if ((await db.firms.get(id))?.rev !== previous)
      throw Error("Firm data changed in another window. Retry.");
    await db.firms.put({ id, rev: uuid(), data });
  });
}
export function expired(grant?: Grant) {
  return (
    !!grant &&
    (!!grant.blocked ||
      grant.expires <= Date.now() ||
      (grant.renewed ?? 0) > Date.now() + 60000)
  );
}
export function allowed(grant: Grant | undefined, kind: string) {
  if (!grant) return true;
  if (expired(grant)) return false;
  return (
    grant.role === "manager" ||
    (grant.role === "preparer" && kind !== "review") ||
    (grant.role === "reviewer" && ["note", "review"].includes(kind))
  );
}
async function lockEvent(e: Event, k = key): Promise<Event | Sealed> {
  if (!k) return e;
  return {
    id: e.id,
    eng: e.eng,
    data: await seal(
      k,
      e.eng + e.id,
      new TextEncoder().encode(JSON.stringify(e)),
    ),
  };
}
async function readEvent(stored: Event | Sealed): Promise<Event> {
  if ("payload" in stored) return stored;
  if (!key) throw Error("Workspace locked");
  const raw = await unseal(key, stored.eng + stored.id, stored.data);
  const e = eventSchema.parse(JSON.parse(new TextDecoder().decode(raw)));
  if (e.id !== stored.id || e.eng !== stored.eng)
    throw Error("Unexpected record");
  return e;
}
function attachment(e: Event) {
  const p = e.payload;
  return p.kind === "doc" ? p.value : p.kind === "ledger" ? p : undefined;
}
type Prepared = {
  row: Stored;
  blob?: Binary;
  root?: { id: string; eng: string };
};
async function prepare(e: Event, k = key): Promise<Prepared> {
  const content = attachment(e);
  if (!content?.data)
    return {
      row: await lockEvent(e, k),
      root: e.payload.kind === "eng" ? { id: e.id, eng: e.eng } : undefined,
    };
  const raw = bytes(content.data);
  if ((await hash(raw)) !== content.hash)
    throw Error("Attachment fingerprint mismatch.");
  // Never expose content hashes as vault keys or share encrypted bytes across records.
  const ref = k ? e.id : e.eng + "/" + content.hash;
  const payload =
    e.payload.kind === "doc"
      ? { ...e.payload, value: { ...e.payload.value, data: "" } }
      : { ...e.payload, data: "" };
  const record = await lockEvent({ ...e, payload } as Event, k);
  return {
    row: { id: e.id, eng: e.eng, ref, length: content.data.length, record },
    blob: { id: ref, data: k ? await seal(k, "attachment/" + ref, raw) : raw },
  };
}
async function prepareBatch(events: Event[], k = key) {
  const result: Prepared[] = [];
  for (let start = 0; start < events.length; start += 64) {
    result.push(
      ...(await Promise.all(
        events.slice(start, start + 64).map((e) => prepare(e, k)),
      )),
    );
  }
  return result;
}
async function persist(records: Prepared[], replace = false) {
  const blobs = records.flatMap((r) => (r.blob ? [r.blob] : []));
  const roots = records.flatMap((r) => (r.root ? [r.root] : []));
  if (blobs.length) await db.blobs.bulkPut(blobs);
  if (roots.length) await db.roots.bulkPut(roots);
  const rows = records.map((r) => r.row);
  if (replace) await db.events.bulkPut(rows);
  else await db.events.bulkAdd(rows);
}

async function decodeRows(rows: (Stored | undefined)[], hydrate = true) {
  const refs = hydrate
    ? [...new Set(rows.flatMap((r) => (r && "ref" in r ? [r.ref] : [])))]
    : [];
  const blobs = new Map(
    (refs.length ? await db.blobs.bulkGet(refs) : []).map((b) => [
      b?.id,
      b?.data,
    ]),
  );
  const decode = async (row: Stored | undefined) => {
    if (!row) throw Error("Missing workspace record.");
    if (!("ref" in row)) return readEvent(row);
    const e = await readEvent(row.record);
    if (!hydrate) return e;
    const target = attachment(e),
      data = blobs.get(row.ref);
    if (
      !data ||
      !target ||
      e.eng !== row.eng ||
      e.id !== row.id ||
      row.ref !== (key ? e.id : e.eng + "/" + target.hash)
    )
      throw Error("Missing or mismatched attachment.");
    const raw = key ? await unseal(key, "attachment/" + row.ref, data) : data;
    if ((await hash(raw)) !== target.hash)
      throw Error("Attachment fingerprint mismatch.");
    target.data = encode(raw);
    return e;
  };
  const run = async () => {
    const result: Event[] = [];
    for (let i = 0; i < rows.length; i += 64)
      result.push(...(await Promise.all(rows.slice(i, i + 64).map(decode))));
    return result;
  };
  return Dexie.currentTransaction ? Dexie.waitFor(run()) : run();
}

export async function engagementIds() {
  // WebKit can reject a nextunique key cursor on a newly created index.
  // Keep the read key-only and collapse duplicate engagement IDs locally.
  const ids = (await db.events.orderBy("eng").keys()) as string[];
  return [...new Set(ids)];
}
export async function engagementHeaders(ids: string[]) {
  const headers: Event[] = [];
  for (const eng of ids) {
    const root = await db.roots.get(eng);
    if (root) {
      const record = await db.events.get(root.id);
      if (record && record.eng === eng && !("ref" in record))
        headers.push(await readEvent(record));
    } else {
      // Legacy folders have no catalogue. Inspect just metadata on opening the picker.
      const previous = await db.events.where({ eng }).toArray();
      for (const row of previous) {
        if ("ref" in row) continue;
        const e = await readEvent(row);
        if (e.payload.kind === "eng") {
          headers.push(e);
          break;
        }
      }
    }
  }
  return headers;
}
// Scope memoisation to one visible engagement. The event store is append-only.
// Re-read the keys on every live query, fetching only previously unseen records.
export function engagementReader(eng: string) {
  let known = new Map<string, Event>();
  return async () => {
    const held = new Set(
      (await db.outbox
        .where({ eng })
        .filter((o) => !!o.held)
        .primaryKeys()) as string[],
    );
    const ids = (
      (await db.events.where({ eng }).primaryKeys()) as string[]
    ).filter((id) => !held.has(id));
    const missing = ids.filter((id) => !known.has(id));
    const next = new Map(known);
    for (let start = 0; start < missing.length; start += 512) {
      const rows = await decodeRows(
        await db.events.bulkGet(missing.slice(start, start + 512)),
      );
      for (const row of rows) next.set(row.id, row);
    }
    const events = ids.map((id) => next.get(id)!);
    known = new Map(events.map((e) => [e.id, e]));
    return { eng, events };
  };
}
export async function heldEvents(eng: string) {
  const grant = await db.grants.get(eng);
  if (!grant || expired(grant)) return [];
  const ids = await db.outbox
    .where({ eng })
    .filter((e) => !!e.held)
    .primaryKeys();
  return decodeRows(await db.events.bulkGet(ids as string[]));
}
export async function openVault(password: string) {
  const config = await db.config.get("vault");
  if (!config) throw Error("No vault configured");
  const k = await derive(password, config.salt);
  await unseal(k, "vault", config.check);
  key = k;
}
export async function enableVault(password: string) {
  const s = salt(),
    k = await derive(password, s),
    check = await seal(k, "vault", new Uint8Array());
  const events = await decodeRows(await db.events.toArray());
  const encrypted = await prepareBatch(events, k);
  await db.transaction(
    "rw",
    [db.events, db.config, db.parts, db.firms, db.blobs, db.roots],
    async () => {
      for (const row of await db.firms.toArray()) {
        if (typeof row.data !== "string")
          throw Error("Firm workspace already locked");
        await db.firms.put({
          ...row,
          data: await Dexie.waitFor(
            seal(k, "firm/" + row.id, new TextEncoder().encode(row.data)),
          ),
        });
      }
      await db.parts.clear();
      if ((await db.events.count()) !== events.length)
        throw Error("Workspace changed. Please retry.");
      await db.config.add({ id: "vault", salt: s, check });
      await db.blobs.clear();
      await persist(encrypted, true);
    },
  );
  key = k;
  for (const field of Object.keys(localStorage))
    if (field.startsWith("map[")) localStorage.removeItem(field);
}
async function checkVault() {
  if (!key && (await db.config.get("vault")))
    throw Error("Unlock the workspace before saving");
}
export async function save(events: Event[], expected?: Event[]) {
  await db.transaction(
    "rw",
    [db.events, db.outbox, db.config, db.grants, db.blobs, db.roots],
    async () => {
      const grants = new Map(
        (await db.grants.toArray()).map((g) => [g.eng, g]),
      );
      for (const eng of new Set(events.map((e) => e.eng))) {
        const extra = events.filter((e) => e.eng === eng),
          filing = extra.some((e) => e.payload.kind === "filing");
        if (
          extra.some(
            (e) => e.id === filingId(eng) && e.payload.kind !== "filing",
          )
        )
          throw Error("Reserved file identifier.");
        if (expected) {
          const keys = new Set(await db.events.where({ eng }).primaryKeys());
          if (
            expected.length !== keys.size ||
            expected.some((v) => v.eng !== eng || !keys.has(v.id))
          )
            throw Error(
              "Engagement changed. Reopen the draft against the latest records.",
            );
        }
        if (
          grants.has(eng) &&
          grants.get(eng)?.role !== "manager" &&
          extra.some((e) => e.payload.kind === "paper")
        ) {
          const previous = await db.events.where({ eng }).toArray();
          const protectedIds = new Set(
            (await decodeRows(previous.filter((v) => !("ref" in v))))
              .filter(permanent)
              .map((e) => e.target),
          );
          if (
            extra.some(
              (e) =>
                permanent(e) ||
                (e.payload.kind === "paper" && protectedIds.has(e.target)),
            )
          )
            throw Error("A manager must update Permanent workpapers.");
        }
        if (filing) {
          if (grants.has(eng))
            throw Error("Shared files require a connected filing command.");
          const stored = await db.events.where({ eng }).toArray();
          const prior = await decodeRows(stored);
          await Dexie.waitFor(verifyFiling([...prior, ...extra]));
        } else if (await db.events.get(filingId(eng)))
          throw Error(
            "Read-only after the report date. Record changes in File assembly.",
          );
      }
      for (const e of events) {
        const grant = grants.get(e.eng);
        if (
          e.payload.kind === "quality"
            ? expired(grant) || !canRecordQuality(grant?.role, e.payload.record)
            : !allowed(grant, e.payload.kind)
        )
          throw Error(
            "Reconnect with a permitted account before saving this change.",
          );
        if (grant) e.by = grant.name;
      }
      if (expected && events.some(touchesProgramme))
        validateProgrammes([...expected, ...events]);
      await checkVault();
      await persist(await Dexie.waitFor(prepareBatch(events)));
      await db.outbox.bulkAdd(events.map(({ id, eng }) => ({ id, eng })));
    },
  );
}
export async function seed() {
  const eng = uuid(),
    ev = [
      event(
        eng,
        { kind: "eng", name: "Harbour & Co Pty Ltd", period: "FY 2026" },
        eng,
      ),
    ];
  const names = [
    "Northline",
    "Atlas Office",
    "Vertex IT",
    "Clearwater",
    "Summit Logistics",
    "Bright Studio",
    "Westfield Hire",
    "Coastal Supply",
    "Apex Advisory",
    "Metro Print",
    "Orbit Systems",
    "Acacia Group",
  ];
  const descriptions = [
    "Commercial fit-out services",
    "Office supplies",
    "Managed IT support",
    "Water filtration",
    "Freight services",
    "Brand design",
    "Equipment rental",
    "Building supplies",
    "Professional services",
    "Brochures",
    "Software licences",
    "Consulting services",
  ];
  let total = 0;
  const batch = ocrBatch();
  try {
    for (const [i, supplier] of names.entries()) {
      const cents = [
          485000, 129800, 324050, 87500, 214500, 660000, 152000, 99890, 550000,
          72500, 132000, 383000,
        ][i],
        date = "2026-06-" + (18 - i).toString().padStart(2, "0"),
        invoice = "INV-" + (1048 - i * 3),
        target = uuid();
      total += cents;
      ev.push(
        event(
          eng,
          {
            kind: "row",
            value: {
              supplier,
              cents,
              date,
              invoice,
              description: descriptions[i],
              source: "June purchases.csv",
              line: i + 2,
              currency: "AUD",
            },
          },
          target,
        ),
      );
      if (i === 6) continue;
      const doc = uuid(),
        { value, info } = await inspectPdf(
          await demoPDF(
            supplier,
            invoice,
            cents + (i === 2 ? 5000 : 0),
            date,
            descriptions[i],
          ),
          undefined,
          batch,
        );
      ev.push({
        ...event(eng, { kind: "doc", value }, doc),
        extensions: { [extractionKey]: info },
      });
      if ([1, 2, 4, 5, 8, 10].includes(i))
        ev.push(
          event(
            eng,
            {
              kind: "decision",
              value: {
                links: [{ doc, region: value.region }],
                status: i === 2 ? "Exception" : "Matched",
                reason:
                  i === 2 ? "Total differs from ledger" : "Agreed to invoice",
              },
            },
            target,
            [],
            "Demo preparer",
          ),
        );
    }
  } finally {
    await batch.close();
  }
  ev.push(
    event(eng, {
      kind: "batch",
      source: "June purchases.csv",
      count: 12,
      total: String(total),
      rejected: [],
    }),
  );
  await save(ev);
  return eng;
}
export type Connection = {
  componentLinks?: unknown;
  session?: string;
  device?: string;
  deviceAdmin?: boolean;
  reservations?: boolean;
  hardened?: boolean;
  url: string;
  token: string;
  role?: string;
  name?: string;
};
export class RecoveryError extends Error {}

export class AccessEnded extends Error {}
export async function endGrant(
  eng: string,
  c?: Connection,
  credential = false,
) {
  await db.transaction("rw", db.grants, async () => {
    const grant = await db.grants.get(eng);
    if (
      !grant ||
      (c &&
        (grant.session !== c.session ||
          grant.origin !== new URL(c.url).origin ||
          grant.name !== c.name))
    )
      return;
    const grants =
      credential && grant.device ? await db.grants.toArray() : [grant];
    for (const g of grants) {
      if (
        g.origin !== grant.origin ||
        g.name !== grant.name ||
        g.device !== grant.device
      )
        continue;
      await db.grants.update(g.eng, {
        expires: 0,
        blocked: c ? "denied" : "local",
        session: uuid(),
      });
      sessionStorage.removeItem("sync" + g.eng);
    }
  });
}
export async function sync(
  eng: string,
  c: Connection,
  command?: Event,
  login = false,
) {
  // Serialise writes to the cursor across tabs without preventing offline editing.
  if (navigator.locks)
    return navigator.locks.request("openaudit-sync-" + eng, () =>
      syncOne(eng, c, command, undefined, login),
    );
  return syncOne(eng, c, command, undefined, login);
}
export async function openTeamPeriod(raw: Instruction, c: Connection) {
  const request = instruction.parse(raw);
  const { eng, destination } = request;
  const create = async () => {
    if (
      (await db.events.where({ eng: destination }).count()) ||
      (await db.grants.get(destination))
    )
      throw Error("Choose an unused team engagement ID.");
    await syncOne(eng, c, undefined, request);
  };
  if (navigator.locks)
    await navigator.locks.request("openaudit-sync-" + eng, create);
  else await create();
  const receive = () => syncOne(destination, c, undefined, "receive");
  try {
    if (navigator.locks)
      await navigator.locks.request("openaudit-sync-" + destination, receive);
    else await receive();
    if (!(await db.events.where({ eng: destination }).count())) throw Error();
  } catch {
    throw Error(
      "Period created. Reconnect using Sync and engagement ID " +
        destination +
        ".",
    );
  }
}
async function syncOne(
  eng: string,
  c: Connection,
  command?: Event,
  period?: Instruction | "receive",
  login = false,
) {
  const url = new URL(c.url || location.origin);
  if (url.username || url.password || url.search || url.hash)
    throw Error(
      "Use the server origin without credentials or query parameters.",
    );
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    throw Error("Use HTTPS for firm sync");
  if (c.hardened && !key) throw Error(vaultMessage);
  const previous = await db.grants.get(eng);
  let expectedSession = previous?.session;
  if (
    !login &&
    previous &&
    (previous.blocked || previous.session !== c.session)
  )
    throw new AccessEnded("Session ended. Reconnect to verify access.");
  if (previous && previous.origin !== url.origin)
    throw Error("This engagement belongs to a different firm server.");
  if (
    previous &&
    previous.name !== c.name &&
    (await db.outbox
      .where({ eng })
      .filter((e) => !e.held)
      .count())
  )
    throw Error("Pending changes must first be synced by their author.");
  const post = async (path: string, body: object) => {
    const r = await fetch(url.origin + "/api/" + path, {
      method: "POST",
      headers: {
        ...vaultHeaders(),
        Authorization: "Bearer " + c.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ eng, ...body }),
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (r.status === 426)
      throw Error(
        "Update OpenAudit to sync contract evidence, tailored programmes or digital reviews.",
      );
    if (r.status === 428) throw Error(vaultMessage);
    if (r.status === 409) {
      const problem = await r.json();
      if (problem.componentChanged)
        throw Error(
          "A component return changed. Sync the reassessment draft and review the group again.",
        );
      if (problem.occupied)
        throw Error(
          "Destination already in use. Reconnect to that period or choose another ID.",
        );
      if (period && problem.stale)
        throw Error(
          "The prior file changed. Sync, then check the selected revisions again.",
        );
      if (problem.historyMismatch)
        throw new RecoveryError(
          "Server history differs from this device. Sync stopped. Local edits retained. Contact your recovery administrator.",
        );
      if (problem.frozen) return { frozen: true };
      if (problem.stale || command)
        throw Error(
          "File changed on the server. Sync and check the latest filing history.",
        );
    }
    if (period && r.status === 400)
      throw Error(
        "Check the selected items, reporting period and unresolved conflicts.",
      );
    if (!r.ok) {
      if (r.status === 403) {
        const problem = await r.json();
        if (problem.denied) {
          await endGrant(eng, c, problem.credential === true);
          throw new AccessEnded(
            "Access denied. Local changes retained. Reconnect with a permitted credential.",
          );
        }
        if (problem.permanent)
          throw Error("A manager must update Permanent workpapers.");
        if (problem.invalidReview)
          throw Error(
            "Review not accepted. Check the recorded author, review extent, device clock and source revision.",
          );
        if (problem.authorMismatch)
          throw Error(
            "Reconnect as the original author before syncing pending records.",
          );
      }
      throw Error("Sync failed (" + r.status + ")");
    }
    return await r.json();
  };
  const cursorKey = "cursor:" + url.origin + ":" + eng;
  // A 0.25 cursor is a number. Upgrade it to an atomic pair after the
  // first successful round trip. Never discard local work on a mismatch.
  const stored = JSON.parse(localStorage.getItem(cursorKey) ?? "0");
  let position: { cursor: number; last?: string | null } =
    typeof stored === "number"
      ? { cursor: stored }
      : { cursor: stored?.cursor, last: stored?.last };
  if (
    !Number.isSafeInteger(position?.cursor) ||
    position.cursor < 0 ||
    (typeof stored !== "number" &&
      (position.cursor
        ? typeof position.last !== "string"
        : position.last !== null))
  )
    throw new RecoveryError(
      "Invalid local sync position. Preserve this device for recovery.",
    );
  const transfer = (body: object) => post("transfer", { ...body, ...position });
  const request = async (body: object) => {
    return (await post("sync", {
      ...body,
      chunked: true,
      contracts: true,
      programmes: true,
      methodologies: true,
      methodologyPeriods: true,
      digitalReviews: true,
      comparativeReviews: true,
      disclosureReturns: true,
      specialistReviews: true,
      wordReturns: true,
    })) as {
      frozen?: boolean;
      grant: {
        component?: string;
        checkedGroup?: string;
        name: string;
        seconds: number;
        role: string;
        device?: string;
      };
      blobs: Record<string, number>;
      actors?: Record<string, string>;
      events: Event[];
      cursor: number;
      last: string | null;
      more: boolean;
    };
  };
  const pending = await db.outbox
    .where({ eng })
    .filter((e) => !e.held)
    .toArray();
  if (period) {
    if (await db.outbox.where({ eng }).count())
      throw Error("Resolve pending or held work before rollover.");
    if (period !== "receive") {
      if (
        !previous ||
        expired(previous) ||
        previous.name !== c.name ||
        previous.role !== "manager"
      )
        throw Error("Reconnect as the assigned manager.");
      const result = await post("rollover", period);
      if (result.destination !== period.destination || !result.root)
        throw Error(
          "Check the destination on the firm server before retrying.",
        );
      return;
    }
  }
  if (
    command &&
    (!previous ||
      expired(previous) ||
      pending.length ||
      command.eng !== eng ||
      command.payload.kind !== "filing")
  )
    throw Error("Reconnect and sync all outstanding work first.");
  // Read outbound attachment bytes only when their transfer batch is ready.
  const storedPending = await db.events.bulkGet(pending.map((p) => p.id));
  const binaries = new Map(
    storedPending.flatMap((row) =>
      row && "ref" in row ? [[row.id, row] as const] : [],
    ),
  );
  const queue = await decodeRows(storedPending, false);
  if (queue.some((e) => e.payload.kind === "filing"))
    throw Error("Keep standalone archives separate from live server files.");
  if (command) queue.push(command);
  if (c.hardened && queue.some((e) => e.by !== c.name))
    throw Error(
      "This server requires every pending record to match the connected account. Keep the original work and connect from its author’s workspace.",
    );
  if (
    queue.some(
      ({ payload: p }) =>
        p.kind === "group" && p.components.some((c) => c.data?.snapshot),
    ) &&
    (await post("profile", {})).componentChecks !== true
  )
    throw Error(
      "Update the firm server to verify component snapshots before sync.",
    );
  if (
    queue.some(comparativeEvent) &&
    (await post("profile", {})).comparativeReviews !== true
  )
    throw Error("Update the firm server before syncing comparative reviews.");
  const digitalReports = new Set(
    queue.flatMap((e) => {
      const d = digitalRecord(e);
      return d ? [d.report] : [];
    }),
  );
  if (
    digitalReports.size &&
    (await post("profile", {})).digitalReviews !== true
  )
    throw Error("Update the firm server before syncing digital comparisons.");
  if (
    queue.some(specialistEvent) &&
    (await post("profile", {})).specialistReviews !== true
  )
    throw Error(
      "Update the firm server before syncing specialist assessments.",
    );
  if (queue.some(wordEvent) && (await post("profile", {})).wordReturns !== true)
    throw Error(
      "Update the firm server before syncing returned Word comparisons.",
    );
  if (
    queue.some(assessed) &&
    (await post("profile", {})).disclosureReturns !== true
  )
    throw Error(
      "Update the firm server before syncing disclosure reassessments.",
    );
  const checkedReports = new Set(digitalReports);
  const disclosureRevisions = new Set(queue.filter(assessed).map((e) => e.id));
  for (const e of queue) {
    const check = comparativeRecord(e);
    if (check) checkedReports.add(check.report);
    if (wordEvent(e)) checkedReports.add(returnRecord(e)!.report);
  }
  // Old servers strip unknown fields. Check before staging or acknowledging any contract.
  if (
    queue.some(
      ({ payload: p }) =>
        (p.kind === "doc" && p.value.contractPages) ||
        ((p.kind === "laws" || p.kind === "claims") && p.contracts),
    ) &&
    (await post("profile", {})).contracts !== true
  )
    throw Error("Update the firm server before sending contract evidence.");
  if (queue.some((e) => e.extensions?.[programmeKey] !== undefined)) {
    const capabilities = await post("profile", {});
    if (
      capabilities.programmes !== true ||
      (capabilities.methodologyPeriods !== true &&
        queue.some((e) => programmeInfo(e)?.basis.edition?.period)) ||
      (capabilities.methodologies !== true &&
        queue.some((e) => programmeInfo(e)?.basis.edition))
    )
      throw Error("Update the firm server before syncing tailored programmes.");
  }
  // Send a queued programme approval after its risk and before dependent papers.
  const programmes = new Set(
    queue.filter((e) => e.extensions?.[programmeKey]).map((e) => e.id),
  );
  for (const e of queue)
    if (e.payload.kind === "paper" && e.payload.response)
      programmes.add(e.payload.response.revision);
  // Keep an approval between its source and dependent workpapers, even
  // when the initial push from an offline replica spans several batches.
  function order(e: Event) {
    const { payload: p, extensions } = e;
    if (assessed(e)) return 4.5;
    switch (p.kind) {
      case "review":
        if (disclosureRevisions.has(p.revision)) return 4.75;
        if (checkedReports.has(p.revision)) return 3.25;
        if (programmes.has(p.revision)) return 0.25;
        return 4;
      case "paper":
        return extensions?.["org.openaudit.financial-source"] ||
          extensions?.["org.openaudit.design"]
          ? 3.5
          : 1;
      case "decision":
        return extensions?.["org.openaudit.allocations"] ? 0.5 : 0;
      case "balance":
      case "evaluation":
        return 1;
      case "lead":
      case "register":
      case "confirmation":
      case "closing":
      case "estimate":
      case "group":
      case "related":
      case "representations":
      case "services":
      case "procedures":
      case "governance":
        return 2;
      case "laws":
      case "claims":
        return p.contracts ? 2.5 : 2;
      case "report":
        return 3;
      case "quality":
        return 5;
      default:
        return 0;
    }
  }
  queue.sort((a, b) => order(a) - order(b) || a.at.localeCompare(b.at));
  let more = true;
  while (queue.length || more) {
    // Keep related reviews after their authored revisions. Leave large blobs in individual requests.
    let size = 0,
      count = 0;
    for (const e of queue) {
      if (
        count === 256 ||
        (count && (order(e) >= 4 || order(e) !== order(queue[0])))
      )
        break;
      const detached = binaries.get(e.id);
      const length = detached?.length ?? attachment(e)?.data.length ?? 0;
      size +=
        length > 1000000
          ? 1000001
          : JSON.stringify(e).length + (detached ? length : 0);
      if (count && size > 1000000) break;
      count++;
      if (size > 1000000 || order(e) >= 4) break;
    }
    const sent = queue.splice(0, count);
    const restored = await decodeRows(
      sent.flatMap((e) => binaries.get(e.id) ?? []),
    );
    let index = 0;
    for (const [i, event] of sent.entries()) {
      if (binaries.has(event.id)) sent[i] = restored[index++];
    }
    const res = await request({
      ...position,
      events: await Promise.all(sent.map((e) => stage(e, transfer))),
    });
    if (res.frozen) {
      // A different device froze the file while this one was offline. Pull the
      // authoritative journal first. Unacknowledged edits stay on this device.
      queue.length = 0;
      more = true;
      continue;
    }
    const incoming = res.events.map((x) => eventSchema.parse(x));
    if (incoming.some((e) => e.eng !== eng)) throw Error("Wrong engagement");
    if (
      !res.grant ||
      res.grant.name !== c.name ||
      !Number.isSafeInteger(res.grant.seconds) ||
      res.grant.seconds <= 0 ||
      res.grant.seconds > (c.hardened ? 24 : 8760) * 3600 ||
      !["preparer", "reviewer", "manager"].includes(res.grant.role) ||
      (c.session && c.device !== res.grant.device)
    )
      throw Error("Update your server and reconnect.");
    if (
      !Number.isSafeInteger(res.cursor) ||
      res.cursor < position.cursor ||
      (res.cursor ? typeof res.last !== "string" : res.last !== null) ||
      (incoming.length
        ? res.last !== incoming.at(-1)!.id || res.cursor === position.cursor
        : res.cursor !== position.cursor ||
          (position.last !== undefined && res.last !== position.last))
    )
      throw Error("Check the server version and sync history before retrying.");
    const consumed: string[] = [];
    for (const e of incoming)
      if (res.blobs?.[e.id])
        consumed.push(
          ...(await receive(e, res.blobs[e.id], transfer, db.parts, key)),
        );
    const sealed = await prepareBatch(incoming);
    await db.transaction(
      "rw",
      [
        db.events,
        db.outbox,
        db.config,
        db.receipts,
        db.parts,
        db.grants,
        db.blobs,
        db.roots,
      ],
      async () => {
        // A late response must never reopen a lock or replace a newer login.
        const latest = await db.grants.get(eng);
        if (latest?.session !== expectedSession)
          throw new AccessEnded(
            "Access changed during sync. Reconnect before retrying.",
          );
        await db.grants.put({
          eng,
          renewed: Date.now(),
          session: c.session,
          origin: url.origin,
          role: res.grant.role,
          component: res.grant.component,
          checkedGroup: res.grant.checkedGroup,
          device: res.grant.device,
          name: res.grant.name,
          expires: Date.now() + 1000 * res.grant.seconds,
        });
        if (consumed.length) await db.parts.bulkDelete(consumed);
        await checkVault();
        if (res.actors)
          await db.receipts.bulkPut(
            Object.entries(res.actors).map(([id, actor]) => ({ id, actor })),
          );
        const existing = await db.events.bulkGet(incoming.map((e) => e.id));
        const fresh: Prepared[] = [];
        for (const [i, e] of incoming.entries()) {
          const old = existing[i];
          if (!old) fresh.push(sealed[i]);
          else if (
            JSON.stringify(eventSchema.parse((await decodeRows([old]))[0])) !==
            JSON.stringify(e)
          )
            throw Error("Event ID collision");
        }
        if (fresh.length) await persist(fresh);
        await db.outbox.bulkDelete([...sent, ...incoming].map((e) => e.id));
        if (incoming.some((e) => e.payload.kind === "filing")) {
          await db.outbox.where({ eng }).modify({ held: true });
          queue.length = 0;
        }
      },
    );
    expectedSession = c.session;
    position = { cursor: res.cursor, last: res.last };
    localStorage.setItem(cursorKey, JSON.stringify(position));
    more = res.more;
  }
}

// Secondary index only. No clear text or document hash is written outside the
// encrypted event store. The ID is the existing local event target, not a hash.
export async function readPageIndex(id: string, digest: string) {
  if (!key) return;
  try {
    const r = await db.search.get(id);
    if (r) {
      const value = JSON.parse(
        new TextDecoder().decode(
          await unseal(key, "search/v1/" + r.id, r.data),
        ),
      );
      if (
        value.digest === digest &&
        Array.isArray(value.pages) &&
        value.pages.every((v: unknown) => typeof v === "string")
      )
        return value.pages as string[];
    }
  } catch {
    /* Ignore and rebuild a missing or damaged secondary index. */
  }
}
export async function writePageIndex(
  id: string,
  digest: string,
  pages: string[],
) {
  if (!key) return;
  try {
    const data = await seal(
      key,
      "search/v1/" + id,
      new TextEncoder().encode(JSON.stringify({ digest, pages })),
    );
    await db.transaction("rw", db.search, async () => {
      await db.search.put({ id, at: Date.now(), data });
      await db.search.orderBy("at").reverse().offset(64).delete();
    });
  } catch {
    /* Storage pressure must not stop the search. */
  }
}
