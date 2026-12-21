import JSZip from "jszip";
import { versioned, eventSchema, type Event } from "./core.ts";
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
    } else if (e.payload.kind === "ledger") {
      await add("financials/" + e.id + ".parquet", bytes(e.payload.data));
      lines.push(JSON.stringify({ ...e, payload: { ...e.payload, data: "" } }));
    } else lines.push(JSON.stringify(e));
  }
  await add("audit-trail.jsonl", new TextEncoder().encode(lines.join("\n")));
  zip.file(
    "manifest.json",
    JSON.stringify(
      { version: "0.2", engagement: events[0].eng, files: paths },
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
      !/^(financials\/[a-f0-9-]+\.parquet|manifest\.json|audit-trail\.jsonl|evidence\/originals\/[a-f0-9-]+\.pdf)$/.test(
        f.name,
      )
    )
      throw Error("Invalid archive entry");
  }
  const m = JSON.parse(await zip.file("manifest.json")!.async("text"));
  if (!["0.1", "0.2"].includes(m.version)) throw Error("Unsupported format");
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
  const ledgers = events.filter((e) => e.payload.kind === "ledger").length;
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
    Object.keys(m.files).length !== docs.size + ledgers + 1 ||
    Object.values(zip.files).filter((f) => !f.dir).length !==
      docs.size + ledgers + 2
  )
    throw Error("Invalid engagement");
  for (const e of events) {
    const p = e.payload;
    if (
      e.eng !== m.engagement ||
      (e.parents.length > 0 && !versioned(p.kind)) ||
      e.parents.some(
        (id) =>
          targets.get(id) !== e.target ||
          byId.get(id)?.payload.kind !== p.kind ||
          id === e.id,
      ) ||
      (p.kind === "plan" && e.target !== m.engagement) ||
      (p.kind === "note" && !rows.has(e.target)) ||
      (p.kind === "review" &&
        !["decision", "paper", "threshold"].includes(
          byId.get(p.revision)?.payload.kind || "",
        )) ||
      (p.kind === "resolution" &&
        !["ledger", "batch"].includes(
          byId.get(p.source)?.payload.kind || "",
        )) ||
      (p.kind === "paper" &&
        p.evidence.some(
          (l) =>
            !rows.has(l.row) ||
            targets.get(l.revision) !== l.row ||
            byId.get(l.revision)?.payload.kind !== "decision",
        )) ||
      (p.kind === "sample" && p.selected.some((id) => !rows.has(id))) ||
      (p.kind === "checkpoint" &&
        p.basis.some((id) => !byId.has(id) || id === e.id)) ||
      (p.kind === "decision" &&
        (!rows.has(e.target) || p.value.links.some((l) => !docs.has(l.doc)))) ||
      (p.kind === "review" && targets.get(p.revision) !== e.target)
    )
      throw Error("Broken reference");
    if (p.kind === "ledger") {
      const raw = await get("financials/" + e.id + ".parquet");
      if ((await hash(raw)) !== p.hash) throw Error("Ledger mismatch");
      p.data = encode(raw);
    }
    if (p.kind === "doc") {
      const path = "evidence/originals/" + e.target + ".pdf";
      const raw = await get(path);
      if (m.files[path] !== p.value.hash) throw Error("PDF mismatch");
      p.value.data = encode(raw);
    }
  }
  return events;
}
