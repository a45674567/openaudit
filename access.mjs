import { identity } from "./src/quality.ts";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
const users = JSON.parse(process.env.AUDIT_USERS || "[]");
const issuer = process.env.AUDIT_ISSUER,
  audience = process.env.AUDIT_AUDIENCE,
  jwks = process.env.AUDIT_JWKS;
if (
  (issuer || audience || jwks) &&
  (!issuer?.startsWith("https://") ||
    !jwks?.startsWith("https://") ||
    !audience)
)
  throw Error("Configure HTTPS issuer, JWKS URL and audience together");
const keys = jwks ? createRemoteJWKSet(new URL(jwks)) : null;
for (const u of users) {
  if (
    (u.qualityRole !== undefined || u.qualityFirm !== undefined) &&
    (!["director", "officer"].includes(u.qualityRole) ||
      u.role === "client" ||
      typeof u.qualityFirm !== "string" ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(u.qualityFirm) ||
      typeof u.name !== "string" ||
      !u.name.trim() ||
      u.name.trim() !== u.name ||
      u.name.length > 160 ||
      users.some(
        (x) =>
          x !== u &&
          x.qualityFirm === u.qualityFirm &&
          identity(x.name) === identity(u.name),
      ))
  )
    throw Error("Invalid firm quality assignment or ambiguous name");
  if (
    !u.name ||
    !Array.isArray(u.engagements) ||
    !["manager", "preparer", "reviewer", "client"].includes(u.role) ||
    (!keys && !u.token) ||
    (keys && !u.sub)
  )
    throw Error("Incomplete account");
  if (
    users.some(
      (x) =>
        x !== u &&
        (x.name === u.name || (keys ? x.sub === u.sub : x.token === u.token)),
    )
  )
    throw Error("Duplicate account");
}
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
  const key = process.env.AUDIT_DATA_KEY
    ? Buffer.from(process.env.AUDIT_DATA_KEY, "base64")
    : null;
  if (key && key.length !== 32)
    throw Error("AUDIT_DATA_KEY needs 32 random bytes encoded as base64");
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
    if (decrypt(check.value, "protection") !== "OpenAudit")
      throw Error("Incorrect database key or mode");
  } else {
    if (key && (await db.prepare("SELECT 1 FROM changes LIMIT 1").get()))
      throw Error(
        "An encrypted server needs a fresh database. Restore from verified backups.",
      );
    await db
      .prepare("INSERT INTO settings VALUES('protection',?)")
      .run(encrypt("OpenAudit", "protection"));
  }
  return { encrypt, decrypt };
}
