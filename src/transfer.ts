import type { Event } from "./core";
import { bytes, hash } from "./bytes";
import { seal, unseal } from "./protection";
import type { Table } from "dexie";
export type Part = { id: string; data: string | Uint8Array<ArrayBuffer> };
export type Grant = {
  component?: string;
  checkedGroup?: string;
  eng: string;
  origin: string;
  expires: number;
  renewed?: number;
  session?: string;
  blocked?: "denied" | "local";
  device?: string;
  name: string;
  role: string;
};
export type Transfer = (
  body: object,
) => Promise<{ parts?: number[]; data?: string }>;
const width = 1048576;
function blob(e: Event) {
  return e.payload.kind === "doc"
    ? e.payload.value
    : e.payload.kind === "ledger"
      ? e.payload
      : null;
}
export async function stage(e: Event, send: Transfer) {
  const value = blob(e);
  if (!value || value.data.length <= width) return e;
  const meta = { id: e.id, hash: value.hash, length: value.data.length };
  const response = await send({ ...meta, action: "status" });
  const complete = new Set(response.parts);
  if (
    !Array.isArray(response.parts) ||
    complete.size !== response.parts.length ||
    response.parts.some(
      (n) =>
        !Number.isSafeInteger(n) ||
        n < 0 ||
        n >= Math.ceil(value.data.length / width),
    )
  )
    throw Error("Invalid transfer checkpoint");
  for (let i = 0; i * width < value.data.length; i++) {
    if (complete.has(i)) continue;
    await send({
      ...meta,
      action: "write",
      part: i,
      data: value.data.slice(i * width, (i + 1) * width),
    });
  }
  const copy = structuredClone(e);
  blob(copy)!.data = "";
  return copy;
}
export async function receive(
  e: Event,
  length: number,
  send: Transfer,
  cache: Table<Part, string>,
  key: CryptoKey | undefined,
) {
  const field = blob(e);
  if (
    !field ||
    field.data ||
    !Number.isSafeInteger(length) ||
    length <= width ||
    length > 28000000
  )
    throw Error("Invalid file descriptor");
  const meta = { id: e.id, hash: field.hash, length };
  const ids: string[] = [],
    chunks: string[] = [];
  for (let i = 0; i * width < length; i++) {
    const id = [e.eng, e.id, field.hash, i].join(":");
    ids.push(id);
    const cached = await cache.get(id);
    if (cached && typeof cached.data === "string" && !key) {
      chunks.push(cached.data);
      continue;
    }
    if (cached && typeof cached.data !== "string" && key) {
      try {
        chunks.push(
          new TextDecoder("utf-8", { fatal: true }).decode(
            await unseal(key, id, cached.data),
          ),
        );
        continue;
      } catch {
        // Only discard an invalid transfer cache entry. The original is on the server.
        await cache.delete(id);
      }
    }
    const { data } = await send({ ...meta, action: "read", part: i });
    if (!data || data.length !== Math.min(width, length - i * width))
      throw Error("Incomplete download");
    await cache.put({
      id,
      data: key ? await seal(key, id, new TextEncoder().encode(data)) : data,
    });
    chunks.push(data);
  }
  const merged = chunks.join("");
  try {
    if (merged.length !== length || (await hash(bytes(merged))) !== field.hash)
      throw Error();
  } catch {
    await cache.bulkDelete(ids);
    throw Error("Invalid file fingerprint");
  }
  field.data = merged;
  return ids;
}
