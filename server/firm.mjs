import { appendEntry, readJournal } from "../src/firm.ts";

// Only a dedicated firm grant can open this table. Engagement roles (including
// manager) and engagement IDs do not imply access to any firm records.
export function firmService(db, { encrypt, decrypt }, offlineHours) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS firm_records(seq INTEGER PRIMARY KEY,firm TEXT NOT NULL,id TEXT NOT NULL,actor TEXT NOT NULL,entry TEXT NOT NULL,UNIQUE(firm,id)); CREATE INDEX IF NOT EXISTS firm_order ON firm_records(firm,seq)",
  );
  const read = db.prepare(
      "SELECT id,actor,entry FROM firm_records WHERE firm=? ORDER BY seq",
    ),
    put = db.prepare(
      "INSERT INTO firm_records(firm,id,actor,entry) VALUES(?,?,?,?)",
    );
  return async (
    user,
    { firm, cursor, last, pending, methodologies, methodologyPeriods },
  ) => {
    const role = user.qualityRole;
    if (!role || !firm || user.qualityFirm !== firm || user.role === "client")
      return { status: 403, data: { denied: true } };
    if (
      !Number.isSafeInteger(cursor) ||
      cursor < 0 ||
      !Array.isArray(pending) ||
      pending.length > 256
    )
      return { status: 400 };
    const context = (id, actor) => JSON.stringify(["firm", firm, id, actor]);
    return db.transaction(firm, { name: user.name, role }, async () => {
      const records = await read.all(firm);
      if (cursor > records.length || (records[cursor - 1]?.id ?? null) !== last)
        return { status: 409 };
      const journal = readJournal(
        records.map((row) =>
          JSON.parse(decrypt(row.entry, context(row.id, row.actor))),
        ),
      );
      if (
        methodologies !== true &&
        [...journal, ...pending].some((e) => e?.data?.kind === "Methodology")
      )
        return { status: 426, data: { upgrade: true } };
      if (
        methodologyPeriods !== true &&
        [...journal, ...pending].some(
          (e) => e?.data?.kind === "Methodology" && e.data.period,
        )
      )
        return { status: 426, data: { upgrade: true } };
      const known = new Map(journal.map((e) => [e.id, e]));
      // Replay against the uploader's last acknowledged prefix. Other writers'
      // changes remain independent branches until reconciled by a new entry.
      const base = journal.slice(0, cursor),
        additions = [];
      for (const raw of pending) {
        if (raw.by !== user.name) return { status: 403 };
        const entry = appendEntry(base, raw, role),
          prior = known.get(entry.id);
        if (prior && JSON.stringify(prior) !== JSON.stringify(entry))
          return { status: 409 };
        base.push(entry);
        if (!prior) additions.push(entry);
      }
      const entries = [...journal, ...additions];
      if (
        entries.length > 10000 ||
        Buffer.byteLength(JSON.stringify(entries)) > 20000000
      )
        return { status: 413 };
      for (const e of additions)
        await put.run(
          firm,
          e.id,
          user.name,
          encrypt(JSON.stringify(e), context(e.id, user.name)),
        );
      return {
        status: 200,
        data: {
          name: user.name,
          role,
          firm,
          entries,
          expires: Date.now() + offlineHours * 3600000,
        },
      };
    });
  };
}
