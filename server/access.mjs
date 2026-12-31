import { configuration } from "./configuration.mjs";
import { protection } from "./protection.mjs";
import { createHash, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
export const settings = configuration(process.env);
const { key } = settings;
const digest = (token) => createHash("sha256").update(token).digest();
export function makeAuthorizer(
  { users, issuer, audience, jwks, passkeyAcr },
  resolveKeys = createRemoteJWKSet,
) {
  const keys = jwks ? resolveKeys(new URL(jwks)) : null;
  const tokens = keys
    ? []
    : users.flatMap((user) =>
        user.devices
          ? user.devices
              .filter((d) => d.revoked === false)
              .map((d) => ({
                user: { ...user, device: d.label },
                known: digest(d.token),
              }))
          : [{ user, known: digest(user.token) }],
      );
  return async function authenticate(header = "") {
    if (!header.startsWith("Bearer ")) return;
    const token = header.slice(7);
    if (!keys) {
      const presented = digest(token);
      let match;
      for (const { user, known } of tokens)
        if (timingSafeEqual(known, presented)) match = user;
      return match;
    }
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        audience,
        requiredClaims: ["sub", "exp"],
        algorithms: ["RS256", "ES256"],
      });
      if (passkeyAcr && payload.acr !== passkeyAcr) return;
      return users.find((u) => u.sub === payload.sub);
    } catch {
      return;
    }
  };
}
export const authorize = makeAuthorizer(settings);
export async function storage(db) {
  const { encrypt, decrypt, context } = protection(key, settings.hardened);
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
