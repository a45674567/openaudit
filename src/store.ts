import Dexie, { type Table } from "dexie";
import { event, eventSchema, uuid, type Event } from "./core";
import { demoPDF, extract } from "./pdf";
export const db = new Dexie("openaudit") as Dexie & {
  events: Table<Event, string>;
  outbox: Table<{ id: string; eng: string }, string>;
};
db.version(1).stores({ events: "id,eng", outbox: "id,eng" });
export async function save(events: Event[]) {
  await db.transaction("rw", db.events, db.outbox, async () => {
    await db.events.bulkAdd(events);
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
export type Connection = { url: string; token: string };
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
      events: Event[];
      cursor: number;
      more: boolean;
    };
  };
  const pending = await db.outbox.where({ eng }).toArray();
  const queue = (await db.events.bulkGet(pending.map((p) => p.id))).filter(
    Boolean,
  ) as Event[];
  queue.sort((a, b) => a.at.localeCompare(b.at));
  const key = "cursor:" + url.origin + ":" + eng;
  let more = true;
  while (queue.length || more) {
    const sent = queue.splice(0, 1),
      res = await request({
        cursor: Number(localStorage.getItem(key)),
        events: sent,
      });
    const incoming = res.events.map((x) => eventSchema.parse(x));
    if (incoming.some((e) => e.eng !== eng)) throw Error("Wrong engagement");
    await db.transaction("rw", db.events, db.outbox, async () => {
      for (const e of incoming) {
        const old = await db.events.get(e.id);
        if (!old) await db.events.add(e);
        else if (JSON.stringify(eventSchema.parse(old)) !== JSON.stringify(e))
          throw Error("Event ID collision");
      }
      await db.outbox.bulkDelete(sent.map((e) => e.id));
    });
    localStorage.setItem(key, String(res.cursor));
    more = res.more;
  }
}
