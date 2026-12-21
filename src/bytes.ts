export const hash = async (data: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
export const bytes = (data: string) =>
  Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
export function encode(data: Uint8Array) {
  let s = "";
  for (let i = 0; i < data.length; i += 32768)
    s += String.fromCharCode(...data.slice(i, i + 32768));
  return btoa(s);
}
