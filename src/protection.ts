const utf8 = new TextEncoder();
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export const salt = () => random(16);
export async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 12)
    throw Error("Use a passphrase of at least 12 characters");
  const material = await crypto.subtle.importKey(
    "raw",
    utf8.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(
  key: CryptoKey,
  context: string,
  raw: Uint8Array<ArrayBuffer>,
) {
  const iv = random(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8.encode(context) },
    key,
    raw,
  );
  const data = new Uint8Array(12 + ciphertext.byteLength);
  data.set(iv);
  data.set(new Uint8Array(ciphertext), 12);
  return data;
}
export async function unseal(
  key: CryptoKey,
  context: string,
  data: Uint8Array<ArrayBuffer>,
) {
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: data.subarray(0, 12),
          additionalData: utf8.encode(context),
        },
        key,
        data.subarray(12),
      ),
    );
  } catch {
    throw Error("Wrong passphrase or damaged data");
  }
}
const magic = "OpenAudit-1";
export async function protect(raw: Uint8Array, password: string) {
  const s = salt(),
    key = await derive(password, s),
    data = await seal(key, magic, new Uint8Array(raw));
  const file = new Uint8Array(magic.length + s.length + data.length);
  file.set(utf8.encode(magic));
  file.set(s, magic.length);
  file.set(data, magic.length + s.length);
  return file;
}
export async function unlockPackage(file: File, password: string) {
  if (file.size > 200000055) throw Error("File exceeds size limit");
  const raw = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(raw.slice(0, magic.length)) !== magic)
    throw Error("Unsupported encrypted package");
  const key = await derive(
    password,
    raw.slice(magic.length, magic.length + 16),
  );
  return new File(
    [await unseal(key, magic, raw.slice(magic.length + 16))],
    "engagement.audit",
  );
}
