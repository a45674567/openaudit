import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
export function protection(key, hardened) {
  // Separate the two database profiles so an older server or missing mode
  // cannot silently resume writes with a weaker author policy.
  const context = hardened ? "protection/hardened-v1" : "protection";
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
  return { encrypt, decrypt, context };
}
