export const hash = async (data: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
export function bytes(data: string): Uint8Array<ArrayBuffer> {
  const native = (
    Uint8Array as typeof Uint8Array & {
      fromBase64?: (data: string) => Uint8Array<ArrayBuffer>;
    }
  ).fromBase64;
  if (native) return native.call(Uint8Array, data);
  const text = atob(data),
    raw = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) raw[i] = text.charCodeAt(i);
  return raw;
}
export function encode(data: Uint8Array) {
  const native = (data as Uint8Array & { toBase64?: () => string }).toBase64;
  if (native) return native.call(data);
  let s = "";
  for (let i = 0; i < data.length; i += 32768)
    s += String.fromCharCode(...data.subarray(i, i + 32768));
  return btoa(s);
}
