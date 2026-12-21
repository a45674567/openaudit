import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { resolve, extname } from "node:path";
import { createHash } from "node:crypto";
import { eventSchema } from "./src/core.ts";
if (process.argv.includes("--help")) {
  console.log(
    "Usage: node server.mjs [--help] [--version]\nServe OpenAudit. Configure HOST, PORT, AUDIT_DB, AUDIT_USERS and AUDIT_ORIGINS in the environment.",
  );
  process.exit();
}
if (process.argv.includes("--version")) {
  console.log("OpenAudit 0.1.0");
  process.exit();
}
const users = JSON.parse(process.env.AUDIT_USERS || "[]");
const db = new DatabaseSync(process.env.AUDIT_DB || "audit.sqlite");
db.exec(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS changes(seq INTEGER PRIMARY KEY,eng TEXT,id TEXT UNIQUE,actor TEXT,event TEXT);CREATE INDEX IF NOT EXISTS room ON changes(eng,seq)",
);
const get = db.prepare("SELECT actor,event FROM changes WHERE id=? AND eng=?");
const put = db.prepare(
  "INSERT INTO changes(eng,id,actor,event) VALUES(?,?,?,?)",
);
const changes = db.prepare(
  "SELECT seq,event FROM changes WHERE eng=? AND seq>? ORDER BY seq LIMIT 32",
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
    if (req.url !== "/api/sync") {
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
    const user = users.find(
      (u) => u.token && req.headers.authorization === "Bearer " + u.token,
    );
    if (!user || req.method !== "POST") return reply(403);
    let size = 0,
      parts = [];
    for await (const chunk of req) {
      if ((size += chunk.length) > 30000000) return reply(413);
      parts.push(chunk);
    }
    const { eng, cursor, events } = JSON.parse(Buffer.concat(parts));
    if (!user.engagements.includes(eng)) return reply(403);
    if (
      !Number.isSafeInteger(cursor) ||
      cursor < 0 ||
      !Array.isArray(events) ||
      events.length > 1
    )
      return reply(400);
    for (const raw of events) {
      const e = eventSchema.parse(raw),
        p = e.payload;
      if (e.eng !== eng) return reply(400);
      if (e.parents.length && !["plan", "decision"].includes(p.kind))
        return reply(400);
      const existing = get.get(e.id, eng);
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
        const decision = get.get(p.revision, eng);
        if (
          !decision ||
          decision.actor === user.name ||
          JSON.parse(decision.event).target !== e.target ||
          JSON.parse(decision.event).payload.kind !== "decision"
        )
          return reply(403);
      }
      if (
        p.kind === "doc" &&
        createHash("sha256")
          .update(Buffer.from(p.value.data, "base64"))
          .digest("hex") !== p.value.hash
      )
        return reply(400);
      put.run(eng, e.id, user.name, JSON.stringify(e));
    }
    const out = [];
    let next = cursor,
      n = 0;
    for (const row of changes.iterate(eng, cursor)) {
      out.push(JSON.parse(row.event));
      next = row.seq;
      n += row.event.length;
      if (n > 2000000) break;
    }
    reply(200, {
      events: out,
      cursor: next,
      more: out.length === 32 || n > 2000000,
    });
  } catch {
    reply(400);
  }
}).listen(
  Number(process.env.PORT || 4173),
  process.env.HOST || "127.0.0.1",
  () => console.log("OpenAudit server ready"),
);
