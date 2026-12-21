import Dexie, { type Table } from "dexie";
import { event, eventSchema, uuid, type Event } from "./core";
import { demoPDF, extract } from "./pdf";
import { salt, seal, unseal, derive } from "./protection";
type Sealed = { eng: string; id: string; data: Uint8Array<ArrayBuffer> };
type Config = {
  id: string;
  salt: Uint8Array<ArrayBuffer>;
  check: Uint8Array<ArrayBuffer>;
};
let key: CryptoKey | undefined;
export const isUnlocked = () => !!key;
export const db = new Dexie("openaudit") as Dexie & {
  events: Table<Event | Sealed, string>;
  config: Table<Config, string>;
  receipts: Table<{ id: string; actor: string }, string>;
  outbox: Table<{ id: string; eng: string }, string>;
};
db.version(1).stores({ events: "id,eng", outbox: "id,eng" });
db.version(2).stores({ config: "id" });
db.version(3).stores({ receipts: "id" });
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
export async function loadEvents() {
  return Promise.all((await db.events.toArray()).map(readEvent));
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
  const events = await loadEvents();
  const encrypted = await Promise.all(events.map((e) => lockEvent(e, k)));
  await db.transaction("rw", db.events, db.config, async () => {
    if ((await db.events.count()) !== events.length)
      throw Error("Workspace changed. Please retry.");
    await db.config.add({ id: "vault", salt: s, check });
    await db.events.bulkPut(encrypted);
  });
  key = k;
  for (const field of Object.keys(localStorage))
    if (field.startsWith("map[")) localStorage.removeItem(field);
}
async function checkVault() {
  if (!key && (await db.config.get("vault")))
    throw Error("Unlock the workspace before saving");
}
export async function save(events: Event[]) {
  const data = await Promise.all(events.map((e) => lockEvent(e)));
  await db.transaction("rw", db.events, db.outbox, db.config, async () => {
    await checkVault();
    await db.events.bulkAdd(data);
    await db.outbox.bulkAdd(events.map(({ id, eng }) => ({ id, eng })));
  });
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
      value = await extract(
        await demoPDF(
          supplier,
          invoice,
          cents + (i === 2 ? 5000 : 0),
          date,
          descriptions[i],
        ),
      );
    ev.push(event(eng, { kind: "doc", value }, doc));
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
  url: string;
  token: string;
  role?: string;
  name?: string;
};
export async function sync(eng: string, c: Connection) {
  const url = new URL(c.url || location.origin);
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    throw Error("Use HTTPS for firm sync");
  const request = async (body: object) => {
    const r = await fetch(url.origin + "/api/sync", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + c.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ eng, ...body }),
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw Error("Sync failed (" + r.status + ")");
    return (await r.json()) as {
      actors?: Record<string, string>;
      events: Event[];
      cursor: number;
      more: boolean;
    };
  };
  const pending = await db.outbox.where({ eng }).toArray();
  const queue = await Promise.all(
    (await db.events.bulkGet(pending.map((p) => p.id))).map((e) => {
      if (!e) throw Error("Missing outbound record");
      return readEvent(e);
    }),
  );
  queue.sort(
    (a, b) =>
      Number(a.payload.kind === "review") -
        Number(b.payload.kind === "review") || a.at.localeCompare(b.at),
  );
  const key = "cursor:" + url.origin + ":" + eng;
  let more = true;
  while (queue.length || more) {
    // Keep related reviews after their authored revisions. Leave large blobs in individual requests.
    let size = 0,
      count = 0;
    for (const e of queue) {
      if (count === 256 || (count && e.payload.kind === "review")) break;
      size += JSON.stringify(e).length;
      if (count && size > 2000000) break;
      count++;
      if (size > 2000000 || e.payload.kind === "review") break;
    }
    const sent = queue.splice(0, count),
      res = await request({
        cursor: Number(localStorage.getItem(key)),
        events: sent,
      });
    const incoming = res.events.map((x) => eventSchema.parse(x));
    if (incoming.some((e) => e.eng !== eng)) throw Error("Wrong engagement");
    const sealed = await Promise.all(incoming.map((e) => lockEvent(e)));
    await db.transaction(
      "rw",
      db.events,
      db.outbox,
      db.config,
      db.receipts,
      async () => {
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
        await db.outbox.bulkDelete(sent.map((e) => e.id));
      },
    );
    localStorage.setItem(key, String(res.cursor));
    more = res.more;
  }
}
