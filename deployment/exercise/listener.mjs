// Synthetic exercises only. Serve HTTP on a dedicated Unix socket with no network.
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { chmodSync, existsSync, lstatSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

export function journal(path, clock = Date.now) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA journal_size_limit=1048576;
 CREATE TABLE IF NOT EXISTS alerts(id TEXT PRIMARY KEY,category TEXT NOT NULL,first INTEGER,last INTEGER,hits INTEGER,ack INTEGER);`);
  const put = db.prepare(`INSERT INTO alerts VALUES(?,?,?,?,1,0)
 ON CONFLICT(id) DO UPDATE SET hits=hits+1,last=excluded.last,ack=0`);
  const rows = db.prepare("SELECT * FROM alerts ORDER BY last DESC LIMIT 1000");
  const trim = db.prepare(
    "DELETE FROM alerts WHERE rowid IN (SELECT rowid FROM alerts ORDER BY last DESC,rowid DESC LIMIT -1 OFFSET 1000) OR last<?",
  );
  const expire = () => trim.run(clock() - 30 * 86400000);
  expire();
  return {
    list() {
      expire();
      return rows.all();
    },
    ack(id) {
      return db.prepare("UPDATE alerts SET ack=1 WHERE id=?").run(id).changes;
    },
    record(category, value) {
      const now = clock();
      const id = createHash("sha256")
        .update(category + ":" + value)
        .digest("hex")
        .slice(0, 24);
      if (
        category === "exercise" &&
        db.prepare("SELECT 1 FROM alerts WHERE id=?").get(id)
      )
        return;
      put.run(id, category, now, now);
      expire();
    },
    close() {
      db.close();
    },
  };
}

const marker =
  /^\/exercise\/events\/((?:request|evidence)-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;
export function listener(log, clock = Date.now) {
  let window = -1,
    count = 0;
  const server = createServer(
    { maxHeaderSize: 8192, requestTimeout: 5000, headersTimeout: 4000 },
    (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Connection", "close");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'; form-action 'none'",
      );
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      const reply = (code, message = "") => {
        res.writeHead(code);
        res.end(message);
      };
      const minute = Math.floor(clock() / 60000);
      if (minute !== window) {
        window = minute;
        count = 0;
      }
      if (++count > 120) return reply(429);
      const path = req.url.split("?", 1)[0];
      // Never collect the body, query string, IP address or supplied credentials.
      try {
        const event = marker.exec(path);
        if (
          event &&
          req.method === "POST" &&
          req.headers["x-openaudit-exercise"] === "synthetic"
        ) {
          log.record("exercise", event[1]);
          return reply(204);
        }
        if (
          [
            "/admin",
            "/admin/login",
            "/.env",
            "/exercise/config/synthetic-drill-only",
          ].includes(path)
        ) {
          log.record("admin", String(minute));
          if (path === "/.env" && req.method === "GET")
            return reply(
              200,
              "# Synthetic exercise only. Public marker, no access.\nOPENAUDIT_DEMO_KEY=synthetic-drill-only\nOPENAUDIT_DEMO_PATH=/exercise/config/synthetic-drill-only\n",
            );
          return reply(
            403,
            "Synthetic administration exercise. Access denied.",
          );
        }
        reply(404);
      } catch {
        reply(503);
      }
    },
  );
  server.maxConnections = 24;
  return server;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (
    process.env.AUDIT_DB ||
    process.env.AUDIT_POSTGRES ||
    process.env.AUDIT_DATA_KEY ||
    process.env.AUDIT_USERS
  )
    throw Error("Refusing firm configuration");
  const db = journal("/alerts/exercise.sqlite"),
    socket = "/socket/exercise.sock";
  switch (process.argv[2]) {
    case "serve": {
      if (existsSync(socket)) {
        if (!lstatSync(socket).isSocket())
          throw Error("Unexpected socket path");
        unlinkSync(socket);
      }
      listener(db).listen(socket, () => {
        chmodSync(socket, 0o660);
        console.log("Exercise socket ready");
      });
      break;
    }
    case "list":
      console.log(JSON.stringify(db.list()));
      db.close();
      break;
    case "ack":
      if (!db.ack(process.argv[3] || "")) process.exitCode = 1;
      db.close();
      break;
    default:
      console.error("Usage: node listener.mjs serve | list | ack ID");
      process.exitCode = 2;
      db.close();
  }
}
