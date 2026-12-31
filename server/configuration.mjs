import { recheckActor } from "../src/group.ts";
import { componentAssignments } from "./components.mjs";
import { z } from "zod";
import { identity } from "../src/quality.ts";

const desktopOrigins = [
  "tauri://localhost",
  "http://tauri.localhost",
  "https://tauri.localhost",
];
function https(value) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" && !url.username && !url.password && !url.hash
  );
}
function exactOrigin(value) {
  if (desktopOrigins.includes(value)) return true;
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.origin === value &&
    (https(value) ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)))
  );
}
function validName(value) {
  return (
    typeof value === "string" &&
    value.trim() === value &&
    !!value &&
    value.length <= 160 &&
    !/[\p{Cc}\p{Cf}]/u.test(value) &&
    identity(value) !== identity(recheckActor) &&
    identity(value) !== identity("Automatic draft merge")
  );
}

// Validate configuration before opening a store. Errors never echo account data.
export function configuration(env) {
  const mode = env.AUDIT_MODE ?? "evaluation";
  if (!["evaluation", "hardened"].includes(mode))
    throw Error("AUDIT_MODE must be evaluation or hardened");
  const hardened = mode === "hardened";
  const issuer = env.AUDIT_ISSUER,
    audience = env.AUDIT_AUDIENCE,
    jwks = env.AUDIT_JWKS;
  if (
    (issuer || audience || jwks) &&
    (!https(issuer) || !https(jwks) || !audience?.trim())
  )
    throw Error("Configure HTTPS issuer, JWKS URL and audience together");
  const passkeyAcr = env.AUDIT_PASSKEY_ACR || undefined;
  if (passkeyAcr && (!jwks || !/^[!-~]{1,200}$/.test(passkeyAcr)))
    throw Error(
      "Passkey assurance requires an exact ACR value and OIDC configuration",
    );
  const offlineHours = Number(env.AUDIT_OFFLINE_HOURS || (hardened ? 24 : 168));
  const limit = hardened ? 24 : 8760;
  if (
    !Number.isFinite(offlineHours) ||
    offlineHours <= 0 ||
    offlineHours > limit
  )
    throw Error("AUDIT_OFFLINE_HOURS must be positive and at most " + limit);
  const origins =
    env.AUDIT_ORIGINS?.split(",").map((s) => s.trim()) ?? desktopOrigins;
  if (hardened && (!env.AUDIT_ORIGINS || !origins.every(exactOrigin)))
    throw Error(
      "Set AUDIT_ORIGINS to exact trusted HTTPS, loopback or desktop origins",
    );
  const encoded = env.AUDIT_DATA_KEY;
  const key = encoded ? Buffer.from(encoded, "base64") : null;
  if (
    (hardened && !key) ||
    (key && (key.length !== 32 || key.toString("base64") !== encoded))
  )
    throw Error(
      "AUDIT_DATA_KEY needs 32 random bytes encoded as canonical base64",
    );
  let users;
  try {
    users = JSON.parse(env.AUDIT_USERS || "[]");
  } catch {
    throw Error("AUDIT_USERS must be a JSON array");
  }
  if (!Array.isArray(users) || (hardened && !users.length))
    throw Error("Configure AUDIT_USERS with firm accounts");
  const names = new Set(),
    credentials = new Set();
  for (const u of users) {
    if (
      !validName(u?.name) ||
      !Array.isArray(u.engagements) ||
      !["manager", "preparer", "reviewer", "client"].includes(u.role)
    )
      throw Error("Incomplete account or invalid name");
    if (
      u.deviceAdmin !== undefined &&
      (typeof u.deviceAdmin !== "boolean" ||
        (u.deviceAdmin && u.role !== "manager"))
    )
      throw Error(
        "Only a manager may be explicitly assigned device administration.",
      );
    if (u.devices !== undefined) {
      if (
        jwks ||
        u.token !== undefined ||
        u.sub !== undefined ||
        !Array.isArray(u.devices) ||
        u.devices.length === 0 ||
        u.devices.length > 100
      )
        throw Error("Use device credentials instead of a shared token.");
      const labels = new Set();
      for (const d of u.devices) {
        if (
          !validName(d?.label) ||
          labels.has(identity(d.label)) ||
          !/^[A-Za-z0-9._~+\/-]{32,}={0,2}$/.test(d.token) ||
          typeof d.token !== "string" ||
          credentials.has(d.token) ||
          typeof d.revoked !== "boolean"
        )
          throw Error("Invalid or duplicate device credential.");
        credentials.add(d.token);
        labels.add(identity(d.label));
      }
    }
    const credential = jwks ? u.sub : u.devices ? u.devices[0].token : u.token;
    if (
      typeof credential !== "string" ||
      !credential.trim() ||
      credential !== credential.trim() ||
      (jwks ? u.token !== undefined : u.sub !== undefined)
    )
      throw Error("Provide one configured account credential per user");
    if (hardened) {
      if (!jwks && !/^[A-Za-z0-9._~+\/-]{32,}={0,2}$/.test(credential))
        throw Error(
          "Use a random bearer token of at least 32 characters per account",
        );
      if (
        !u.engagements.every((id) => z.uuid().safeParse(id).success) ||
        new Set(u.engagements).size !== u.engagements.length
      )
        throw Error("Assign distinct engagement UUIDs to each account");
    }
    if (
      (u.qualityRole !== undefined || u.qualityFirm !== undefined) &&
      (!["director", "officer"].includes(u.qualityRole) ||
        u.role === "client" ||
        typeof u.qualityFirm !== "string" ||
        !/^[A-Za-z0-9_-]{1,80}$/.test(u.qualityFirm))
    )
      throw Error("Invalid firm quality assignment");
    if (
      names.has(identity(u.name)) ||
      (!u.devices && credentials.has(credential))
    )
      throw Error("Duplicate account or ambiguous name");
    names.add(identity(u.name));
    credentials.add(credential);
  }
  return {
    components: componentAssignments(env.AUDIT_COMPONENTS, users),
    mode,
    hardened,
    users,
    issuer,
    passkeyAcr,
    audience,
    jwks,
    key,
    offlineHours,
    origins,
  };
}
