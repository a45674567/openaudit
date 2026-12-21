import { draftIndex } from "./merge.mjs";
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { resolve, extname } from "node:path";
import { createHash } from "node:crypto";
import { eventSchema, versioned } from "./src/core.ts";
if (process.argv.includes("--help")) {
  console.log(
    "Usage: node server.mjs [--help] [--version]\nServe OpenAudit. Configure HOST, PORT, AUDIT_DB, AUDIT_USERS and AUDIT_ORIGINS in the environment.",
  );
  process.exit();
}
if (process.argv.includes("--version")) {
  console.log("OpenAudit 0.3.0");
  process.exit();
}
import { authorize, storage } from "./access.mjs";
import { transfers } from "./transfer.mjs";
import { clientService } from "./portal.mjs";
const db = new DatabaseSync(process.env.AUDIT_DB || "audit.sqlite");
db.exec(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS changes(seq INTEGER PRIMARY KEY,eng TEXT,id TEXT UNIQUE,actor TEXT,event TEXT);CREATE INDEX IF NOT EXISTS room ON changes(eng,seq)",
);
const protection = storage(db),
  { encrypt, decrypt } = protection,
  portal = clientService(db, protection);
const existingRow = db.prepare(
  "SELECT actor,event FROM changes WHERE id=? AND eng=?",
);
function get(id, eng) {
  const record = existingRow.get(id, eng);
  if (record) record.event = decrypt(record.event, eng + id + record.actor);
  return record;
}
const files = transfers(db, protection, get);
const offlineHours = Number(process.env.AUDIT_OFFLINE_HOURS || 168);
if (!Number.isFinite(offlineHours) || offlineHours <= 0 || offlineHours > 8760)
  throw Error("AUDIT_OFFLINE_HOURS must be positive and at most 8760");
const put = db.prepare(
  "INSERT INTO changes(eng,id,actor,event) VALUES(?,?,?,?)",
);
const merge = draftIndex(db, get, (e) =>
  put.run(e.eng, e.id, e.by, encrypt(JSON.stringify(e), e.eng + e.id + e.by)),
);
const changes = db.prepare(
  "SELECT seq,id,actor,event FROM changes WHERE eng=? AND seq>? ORDER BY seq LIMIT 256",
);
const types = {
  ".txt": "text/plain",
  ".svg": "image/svg+xml",
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};
createServer(async (req, res) => {
  const reply = (status, data = {}) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  try {
    if (
      !["/api/sync", "/api/requests", "/api/profile", "/api/transfer"].includes(
        req.url,
      )
    ) {
      if (
        req.method !== "GET" ||
        !/^\/[a-zA-Z0-9_./-]*$/.test(req.url) ||
        req.url.includes("..")
      )
        return reply(404);
      const path = resolve(
        "dist" + (req.url === "/" ? "/index.html" : req.url),
      );
      if (!statSync(path, { throwIfNoEntry: false })?.isFile())
        return reply(404);
      res.setHeader(
        "Content-Type",
        types[extname(path)] || "application/octet-stream",
      );
      createReadStream(path).pipe(res);
      return;
    }
    if (
      (
        process.env.AUDIT_ORIGINS ||
        "tauri://localhost,http://tauri.localhost,https://tauri.localhost"
      )
        .split(",")
        .includes(req.headers.origin)
    ) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader(
        "Access-Control-Allow-Headers",
        "authorization,content-type",
      );
      res.setHeader("Access-Control-Allow-Methods", "POST");
    }
    if (req.method === "OPTIONS") return reply(204);
    const user = await authorize(req.headers.authorization);
    if (!user || req.method !== "POST") return reply(403, { denied: true });
    if (req.url === "/api/profile")
      return reply(200, {
        name: user.name,
        role: user.role,
        engagements: user.engagements,
      });
    if (user.role === "client" && req.url !== "/api/requests")
      return reply(403);
    let size = 0,
      parts = [];
    for await (const chunk of req) {
      if ((size += chunk.length) > 30000000) return reply(413);
      parts.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(parts));
    if (req.url === "/api/requests") return portal(user, body, reply);
    if (req.url === "/api/transfer") return files.handle(user, body, reply);
    const { eng, cursor, events } = body;
    if (!user.engagements.includes(eng)) return reply(403, { denied: true });
    if (
      !Number.isSafeInteger(cursor) ||
      cursor < 0 ||
      !Array.isArray(events) ||
      events.length > 256
    )
      return reply(400);
    const pending = [],
      buckets = [],
      drafts = [];
    for (const raw of events) {
      const e = eventSchema.parse(raw),
        p = e.payload;
      if (e.eng !== eng) return reply(400);
      if (e.parents.length && !versioned(p.kind)) return reply(400);
      if (body.chunked) {
        const bucket = files.hydrate(e, user);
        if (bucket) {
          if (events.length !== 1) return reply(400);
          buckets.push(bucket);
        }
      }
      const existing = get(e.id, eng);
      if (existing) {
        if (existing.event !== JSON.stringify(e)) return reply(409);
        continue;
      }
      if (
        user.role !== "manager" &&
        !(
          (user.role === "preparer" && p.kind !== "review") ||
          (user.role === "reviewer" && ["review", "note"].includes(p.kind))
        )
      )
        return reply(403);
      if (p.kind === "review") {
        const decision = get(p.revision, eng);
        if (
          !decision ||
          decision.actor === user.name ||
          JSON.parse(decision.event).target !== e.target ||
          !["paper", "decision", "threshold"].includes(
            JSON.parse(decision.event).payload.kind,
          ) ||
          JSON.parse(decision.event).payload.ready === false
        )
          return reply(403);
      }
      if (
        (p.kind === "doc" || p.kind === "ledger") &&
        createHash("sha256")
          .update(Buffer.from((p.kind === "doc" ? p.value : p).data, "base64"))
          .digest("hex") !== (p.kind === "doc" ? p.value : p).hash
      )
        return reply(400);
      if (["paper", "plan"].includes(p.kind)) drafts.push(e);
      pending.push([
        eng,
        e.id,
        user.name,
        encrypt(JSON.stringify(e), eng + e.id + user.name),
      ]);
    }
    if (pending.length) {
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const row of pending) put.run(...row);
        if (drafts.length) merge(eng, drafts);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
    for (const bucket of buckets) files.discard(bucket);
    const blobs = {},
      out = [],
      actors = {};
    let next = cursor,
      n = 0;
    for (const row of changes.iterate(eng, cursor)) {
      const change = JSON.parse(decrypt(row.event, eng + row.id + row.actor));
      if (body.chunked) files.split(change, blobs);
      out.push(change);
      actors[row.id] = row.actor;
      next = row.seq;
      n += row.event.length;
      if (n > 2000000) break;
    }
    reply(200, {
      events: out,
      blobs,
      grant: {
        role: user.role,
        name: user.name,
        seconds: Math.floor(offlineHours * 3600),
      },
      actors,
      cursor: next,
      more: out.length === 256 || n > 2000000,
    });
  } catch {
    reply(400);
  }
}).listen(
  Number(process.env.PORT || 4173),
  process.env.HOST || "127.0.0.1",
  () => console.log("OpenAudit server ready"),
);
