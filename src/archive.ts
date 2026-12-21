import JSZip from "jszip";
import { eventSchema, type Event } from "./core.ts";
import { hash, bytes, encode } from "./bytes.ts";
export async function snapshot(events: Event[]) {
  const zip = new JSZip(),
    paths: Record<string, string> = {};
  async function add(path: string, raw: Uint8Array<ArrayBuffer>) {
    paths[path] = await hash(raw);
    zip.file(path, raw);
  }
  const lines = [];
  for (const e of events) {
    if (e.payload.kind === "doc") {
      const v = e.payload.value;
      await add("evidence/originals/" + e.target + ".pdf", bytes(v.data));
      lines.push(
        JSON.stringify({
          ...e,
          payload: { kind: "doc", value: { ...v, data: "" } },
        }),
      );
    } else lines.push(JSON.stringify(e));
  }
  await add("audit-trail.jsonl", new TextEncoder().encode(lines.join("\n")));
  zip.file(
    "manifest.json",
    JSON.stringify(
      { version: "0.1", engagement: events[0].eng, files: paths },
      null,
      2,
    ),
  );
  const raw = await zip.generateAsync({ type: "uint8array" });
  if (raw.byteLength > 200000000)
    throw Error("Snapshot exceeds the 200 MB restore limit");
  return raw;
}
export async function restore(file: File) {
  if (file.size > 200000000) throw Error("Package over 200 MB");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  let size = 0;
  for (const f of Object.values(zip.files)) {
    if (f.dir) continue;
    const meta = (f as any)._data;
    if (
      meta.compressedSize !== meta.uncompressedSize ||
      (size += meta.uncompressedSize) > 200000000 ||
      f.unsafeOriginalName !== f.name ||
      !/^(manifest\.json|audit-trail\.jsonl|evidence\/originals\/[a-f0-9-]+\.pdf)$/.test(
        f.name,
      )
    )
      throw Error("Invalid archive entry");
  }
  const m = JSON.parse(await zip.file("manifest.json")!.async("text"));
  if (m.version !== "0.1") throw Error("Unsupported format");
  const get = async (path: string) => {
    const raw = new Uint8Array(await zip.file(path)!.async("uint8array"));
    if ((await hash(raw)) !== m.files[path])
      throw Error("Fingerprint mismatch");
    return raw;
  };
  const events = new TextDecoder()
    .decode(await get("audit-trail.jsonl"))
    .split("\n")
    .map((s) => eventSchema.parse(JSON.parse(s)));
  const byId = new Map(events.map((e) => [e.id, e]));
  const targets = new Map(events.map((e) => [e.id, e.target])),
    docs = new Set(
      events.filter((e) => e.payload.kind === "doc").map((e) => e.target),
    ),
    rows = new Set(
      events.filter((e) => e.payload.kind === "row").map((e) => e.target),
    );
  if (
    events.filter((e) => e.payload.kind === "eng" && e.target === m.engagement)
      .length !== 1 ||
    targets.size !== events.length ||
    events.filter((e) => e.payload.kind === "eng").length !== 1 ||
    new Set([...docs, ...rows, m.engagement]).size !==
      events.filter((e) => ["doc", "row", "eng"].includes(e.payload.kind))
        .length ||
    Object.keys(m.files).length !== docs.size + 1 ||
    Object.values(zip.files).filter((f) => !f.dir).length !== docs.size + 2
  )
    throw Error("Invalid engagement");
  for (const e of events) {
    const p = e.payload;
    if (
      e.eng !== m.engagement ||
      (e.parents.length > 0 && !["decision", "plan"].includes(p.kind)) ||
      e.parents.some(
        (id) =>
          targets.get(id) !== e.target ||
          byId.get(id)?.payload.kind !== p.kind ||
          id === e.id,
      ) ||
      (p.kind === "plan" && e.target !== m.engagement) ||
      (p.kind === "note" && !rows.has(e.target)) ||
      (p.kind === "review" &&
        byId.get(p.revision)?.payload.kind !== "decision") ||
      (p.kind === "decision" &&
        (!rows.has(e.target) || p.value.links.some((l) => !docs.has(l.doc)))) ||
      (p.kind === "review" && targets.get(p.revision) !== e.target)
    )
      throw Error("Broken reference");
    if (p.kind === "doc") {
      const path = "evidence/originals/" + e.target + ".pdf";
      const raw = await get(path);
      if (m.files[path] !== p.value.hash) throw Error("PDF mismatch");
      p.value.data = encode(raw);
    }
  }
  return events;
}
