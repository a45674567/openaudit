import { backup, DatabaseSync } from "node:sqlite";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { chmod, link, lstat, mkdtemp, open, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pipeline } from "node:stream/promises";
import { parseArgs } from "node:util";
import { readSubmission } from "./server/portal.mjs";
import { protection } from "./server/protection.mjs";

const usage = `Usage: node backup.mjs COMMAND INPUT [-o FILE | --output FILE]
  create            Snapshot a file-backed SQLite server
  pack-postgres     Protect a completed pg_dump -Fc file
  verify            Authenticate a backup without publishing a restore
  restore           Recover SQLite or a PostgreSQL dump into a new file
Set AUDIT_BACKUP_KEY to a separate random 32-byte base64 key.
For SQLite supply the source AUDIT_MODE and AUDIT_DATA_KEY.
PostgreSQL needs a separate pg_restore drill to validate its contents.`;
function requireValid(ok, message) {
  if (!ok) throw new Error(message);
}

function secret(encoded) {
  const key = Buffer.from(encoded || "", "base64");
  requireValid(
    key.length === 32 && key.toString("base64") === encoded,
    "Use a canonical 32-byte base64 key",
  );
  return key;
}

// Read all payloads from the isolated snapshot, never initialise a missing
// key marker or rewrite the source. Keep memory proportional to one record.
function inspect(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("PRAGMA trusted_schema=OFF");
    requireValid(
      db.prepare("PRAGMA integrity_check").get().integrity_check === "ok",
      "SQLite integrity check failed",
    );
    const mode = process.env.AUDIT_MODE ?? "evaluation";
    requireValid(
      ["evaluation", "hardened"].includes(mode),
      "Unknown server mode",
    );
    const key = process.env.AUDIT_DATA_KEY
      ? secret(process.env.AUDIT_DATA_KEY)
      : null;
    const { decrypt, context } = protection(key, mode === "hardened");
    const marker = db
      .prepare("SELECT value FROM settings WHERE name='protection'")
      .get();
    requireValid(
      marker &&
        (key || mode === "evaluation") &&
        decrypt(marker.value, context) === "OpenAudit",
      "Check the database key and mode",
    );
    // Preserve and authenticate live device withdrawals with the store.
    for (const row of db
      .prepare(
        "SELECT name,value FROM settings WHERE name LIKE 'device-denial/%'",
      )
      .iterate()) {
      const record = JSON.parse(decrypt(row.value, row.name));
      requireValid(
        /^device-denial\/[0-9a-f]{64}$/.test(row.name) &&
          typeof record.by === "string" &&
          !!record.by &&
          typeof record.at === "string" &&
          Number.isFinite(Date.parse(record.at)) &&
          typeof record.reason === "string" &&
          !!record.reason,
        "Invalid device withdrawal",
      );
    }
    const counts = {};
    function scan(table, check) {
      counts[table] = 0;
      for (const r of db.prepare("SELECT * FROM " + table).iterate()) {
        check(r);
        counts[table]++;
      }
    }
    scan("changes", (r) => {
      const e = JSON.parse(decrypt(r.event, r.eng + r.id + r.actor));
      requireValid(
        e.eng === r.eng &&
          e.id === r.id &&
          (mode !== "hardened" || e.by === r.actor),
        "Event metadata mismatch",
      );
    });
    const existing = db.prepare("SELECT 1 FROM changes WHERE id=? AND eng=?");
    scan("drafts", (r) =>
      requireValid(existing.get(r.id, r.eng), "Orphaned draft"),
    );
    scan("requests", (r) => {
      const detail = JSON.parse(decrypt(r.detail, r.eng + r.id));
      requireValid(
        (detail.status === "Requested") === (r.body === null),
        "Incomplete request",
      );
      if (r.body !== null)
        readSubmission(
          detail,
          decrypt(r.body, r.eng + r.id + "pdf"),
          r.recipient,
        );
    });
    scan("transfer_parts", (r) => decrypt(r.payload, r.bucket + ":" + r.part));
    scan("firm_records", (r) => {
      const e = JSON.parse(
        decrypt(r.entry, JSON.stringify(["firm", r.firm, r.id, r.actor])),
      );
      requireValid(
        e.id === r.id && e.by === r.actor,
        "Firm record metadata mismatch",
      );
    });
    return { mode, counts };
  } finally {
    db.close();
  }
}

// OAB1 | S or P | 96-bit nonce | ciphertext | 128-bit authentication tag.
// Never parse decrypted bytes or expose an output until authentication passes.
const headerSize = 17,
  tagSize = 16;
async function bytes(path, offset, length) {
  const fh = await open(path, "r");
  try {
    const { bytesRead, buffer } = await fh.read(
      Buffer.alloc(length),
      0,
      length,
      offset,
    );
    requireValid(bytesRead === length, "Truncated file");
    return buffer;
  } finally {
    await fh.close();
  }
}
async function pack(input, dest, key, type) {
  const header = Buffer.concat([Buffer.from("OAB1" + type), randomBytes(12)]);
  const cipher = createCipheriv("aes-256-gcm", key, header.subarray(5));
  cipher.setAAD(header);
  await pipeline(
    createReadStream(input),
    cipher,
    async function* (stream) {
      yield header;
      yield* stream;
      yield cipher.getAuthTag();
    },
    createWriteStream(dest, { flags: "wx", mode: 0o600 }),
  );
}
async function unpack(input, dest, key) {
  const size = (await lstat(input)).size;
  const h = await bytes(input, 0, headerSize);
  const type = h.toString("latin1", 4, 5);
  requireValid(
    h.toString("latin1", 0, 4) === "OAB1" &&
      ["S", "P"].includes(type) &&
      size > headerSize + tagSize,
    "Invalid backup",
  );
  const cipher = createDecipheriv("aes-256-gcm", key, h.subarray(5));
  cipher.setAAD(h);
  cipher.setAuthTag(await bytes(input, size - tagSize, tagSize));
  await pipeline(
    createReadStream(input, { start: headerSize, end: size - tagSize - 1 }),
    cipher,
    createWriteStream(dest, { flags: "wx", mode: 0o600 }),
  );
  return type;
}

async function run(command, input, output) {
  const key = secret(process.env.AUDIT_BACKUP_KEY);
  if (process.env.AUDIT_DATA_KEY)
    requireValid(
      !key.equals(secret(process.env.AUDIT_DATA_KEY)),
      "Use separate backup and server keys",
    );
  requireValid(
    (await lstat(input)).isFile(),
    "Expected an existing regular input file",
  );
  const dir = await mkdtemp(
    join(output ? dirname(resolve(output)) : tmpdir(), ".oa-recovery-"),
  );
  try {
    const raw = join(dir, "snapshot"),
      archive = join(dir, "encrypted");
    const creating = ["create", "pack-postgres"].includes(command);
    let type;
    if (command === "create") {
      const source = new DatabaseSync(input, { readOnly: true });
      try {
        await backup(source, raw);
      } finally {
        source.close();
      }
      type = "S";
    } else if (command === "pack-postgres") type = "P";
    else type = await unpack(input, raw, key);
    const file = command === "pack-postgres" ? input : raw;
    let details;
    if (type === "S") details = inspect(file);
    else {
      requireValid(
        (await bytes(file, 0, 5)).toString("latin1") === "PGDMP",
        "Expected a custom-format PostgreSQL dump",
      );
      details = { requiresPgRestore: true };
    }
    if (creating) await pack(file, archive, key, type);
    if (output) {
      const ready = creating ? archive : raw;
      await chmod(ready, 0o600);
      const fh = await open(ready, "r+");
      try {
        await fh.sync();
      } finally {
        await fh.close();
      }
      // link is exclusive even if the destination appears after validation.
      if (!creating && type === "S")
        for (const ext of ["-wal", "-shm", "-journal"]) {
          await lstat(output + ext).then(
            () => {
              throw Error("Existing SQLite sidecar");
            },
            (e) => {
              if (e.code !== "ENOENT") throw e;
            },
          );
        }
      await link(ready, output);
    }
    console.log(
      JSON.stringify({
        command,
        format: type === "S" ? "sqlite" : "postgres",
        ...details,
      }),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean" },
      version: { type: "boolean" },
      output: { type: "string", short: "o" },
    },
  });
  const [command, input] = positionals;
  if (values.help) console.log(usage);
  else if (values.version) console.log("openaudit-backup 0.105.0");
  else if (
    positionals.length !== 2 ||
    !["create", "verify", "restore", "pack-postgres"].includes(command) ||
    (command === "verify" ? values.output !== undefined : !values.output)
  ) {
    console.error(usage);
    process.exitCode = 2;
  } else {
    try {
      await run(command, input, values.output);
    } catch (e) {
      console.error(
        e.code === "EEXIST"
          ? "Destination already exists. Choose a new path."
          : "Backup operation failed. Check keys, mode, input integrity, available space and destination permissions.",
      );
      process.exitCode = 1;
    }
  }
} catch {
  console.error(usage);
  process.exitCode = 2;
}
