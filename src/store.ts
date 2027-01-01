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
import { demoPDF, inspectPdf } from "./pdf";
import { salt, seal, unseal, derive } from "./protection";
type Sealed = { eng: string; id: string; data: Uint8Array<ArrayBuffer> };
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
  events: Table<Event | Sealed, string>;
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
async function allEvents() {
  return Promise.all((await db.events.toArray()).map(readEvent));
}
export async function loadEvents() {
  const held = new Set(
    (await db.outbox.filter((row) => !!row.held).toArray()).map((x) => x.id),
  );
  return (await allEvents()).filter((e) => !held.has(e.id));
}
export async function heldEvents(eng: string) {
  const grant = await db.grants.get(eng);
  if (!grant || expired(grant)) return [];
  const ids = (await db.outbox.where({ eng }).toArray())
    .filter((e) => e.held)
    .map((e) => e.id);
  return Promise.all(
    (await db.events.bulkGet(ids)).map((row) => readEvent(row!)),
  );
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
  const events = await allEvents();
  const encrypted = await Promise.all(events.map((e) => lockEvent(e, k)));
  await db.transaction(
    "rw",
    db.events,
    db.config,
    db.parts,
    db.firms,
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
      await db.events.bulkPut(encrypted);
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
    db.events,
    db.outbox,
    db.config,
    db.grants,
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
            (await Dexie.waitFor(Promise.all(previous.map(readEvent))))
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
          await Dexie.waitFor(
            (async () =>
              verifyFiling([
                ...(await Promise.all(stored.map(readEvent))),
                ...extra,
              ]))(),
          );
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
      await db.events.bulkAdd(
        await Dexie.waitFor(Promise.all(events.map((e) => lockEvent(e)))),
      );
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
  const queue = await Promise.all(
    (await db.events.bulkGet(pending.map((p) => p.id))).map((e) => {
      if (!e) throw Error("Missing outbound record");
      return readEvent(e);
    }),
  );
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
      size += JSON.stringify(e).length;
      if (count && size > 1000000) break;
      count++;
      if (size > 1000000 || order(e) >= 4) break;
    }
    const sent = queue.splice(0, count),
      res = await request({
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
    const sealed = await Promise.all(incoming.map((e) => lockEvent(e)));
    await db.transaction(
      "rw",
      [db.events, db.outbox, db.config, db.receipts, db.parts, db.grants],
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
        for (const [i, e] of incoming.entries()) {
          const old = await db.events.get(e.id);
          if (!old) await db.events.add(sealed[i]);
          else if (
            JSON.stringify(
              eventSchema.parse(await Dexie.waitFor(readEvent(old))),
            ) !== JSON.stringify(e)
          )
            throw Error("Event ID collision");
        }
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
