import { configuration } from "./configuration.mjs";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
export const settings = configuration(process.env);
const { users, issuer, audience, jwks, key } = settings;
const keys = jwks ? createRemoteJWKSet(new URL(jwks)) : null;
export async function authorize(header = "") {
  if (!header.startsWith("Bearer ")) return;
  const token = header.slice(7);
  if (!keys) return users.find((u) => u.token === token);
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience,
      requiredClaims: ["sub", "exp"],
      algorithms: ["RS256", "ES256"],
    });
    return users.find((u) => u.sub === payload.sub);
  } catch {
    return;
  }
}
export async function storage(db) {
  // Separate the two database profiles so an older server or missing mode
  // cannot silently resume writes with a weaker author policy.
  const context = settings.hardened ? "protection/hardened-v1" : "protection";
  function encrypt(text, context) {
    if (!key) return text;
    const iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(context));
    return Buffer.concat([
      iv,
      cipher.update(text, "utf8"),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64");
  }
  function decrypt(text, context) {
    if (!key) return text;
    const raw = Buffer.from(text, "base64"),
      cipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    cipher.setAAD(Buffer.from(context));
    cipher.setAuthTag(raw.subarray(-16));
    return Buffer.concat([
      cipher.update(raw.subarray(12, -16)),
      cipher.final(),
    ]).toString();
  }
  db.exec(
    "CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY,value TEXT)",
  );
  const check = await db
    .prepare("SELECT value FROM settings WHERE name='protection'")
    .get();
  if (check) {
    try {
      if (decrypt(check.value, context) !== "OpenAudit") throw Error();
    } catch {
      throw Error(
        "Incorrect database key or mode. Hardened mode requires a fresh store.",
      );
    }
  } else {
    if (key && (await db.prepare("SELECT 1 FROM changes LIMIT 1").get()))
      throw Error(
        "An encrypted server needs a fresh database. Restore from verified backups.",
      );
    await db
      .prepare("INSERT INTO settings VALUES('protection',?)")
      .run(encrypt("OpenAudit", context));
  }
  return { encrypt, decrypt };
}
