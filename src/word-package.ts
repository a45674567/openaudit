import CRC from "crc-32";
import { SaxesParser } from "saxes";

// Returned documents are untrusted. Read only a fixed set of OPC parts. Do
// not extract files or use ZIP metadata as the sole bound on inflation.
function requireWord(ok: boolean): asserts ok {
  if (!ok)
    throw Error(
      "Unsupported or damaged Word package. Use a plain OpenAudit DOCX without links, embedded objects, tracked changes or extra parts.",
    );
}

type Part = {
  name: string;
  start: number;
  end: number;
  method: number;
  size: number;
  crc: number;
};
function directory(raw: ArrayBuffer) {
  const view = new DataView(raw);
  const u16 = (p: number) => view.getUint16(p, true);
  const u32 = (p: number) => view.getUint32(p, true);
  const end = raw.byteLength - 22;
  requireWord(
    end >= 0 && u32(end) === 0x06054b50 && !u16(end + 20) && !u32(end + 4),
  );
  const count = u16(end + 10),
    start = u32(end + 16);
  requireWord(
    count > 0 &&
      count <= 64 &&
      count === u16(end + 8) &&
      start + u32(end + 12) === end,
  );
  const parts = new Map<string, Part>();
  const ranges: { from: number; to: number }[] = [];
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let p = start,
    total = 0;
  for (let i = 0; i < count; i++) {
    requireWord(p + 46 <= end && u32(p) === 0x02014b50);
    const length = u16(p + 28),
      local = u32(p + 42),
      flags = u16(p + 8),
      method = u16(p + 10);
    const next = p + 46 + length + u16(p + 30) + u16(p + 32);
    const size = u32(p + 24),
      compressed = u32(p + 20),
      crc = u32(p + 16);
    requireWord(
      length > 0 &&
        length <= 160 &&
        next <= end &&
        !u16(p + 34) &&
        !(flags & ~0x80e) &&
        (method === 8 || (method === 0 && compressed === size)),
    );
    total += size;
    requireWord(
      total <= 24000000 &&
        local + 30 + length <= start &&
        u32(local) === 0x04034b50 &&
        u16(local + 6) === flags &&
        u16(local + 8) === method &&
        u16(local + 26) === length,
    );
    const name = decoder.decode(new Uint8Array(raw, p + 46, length));
    requireWord(
      !parts.has(name) &&
        name === decoder.decode(new Uint8Array(raw, local + 30, length)),
    );
    const allowed =
      /^(?:\[Content_Types\]\.xml|_rels\/(?:\.rels)?|docProps\/(?:(?:app|core|custom)\.xml)?|word\/(?:(?:document|styles|stylesWithEffects|numbering|settings|fontTable|webSettings)\.xml|theme\/(?:theme1\.xml)?|_rels\/(?:document\.xml\.rels)?)?)$/;
    requireWord(allowed.test(name) && (!name.endsWith("/") || size === 0));
    if (name !== "word/document.xml") requireWord(size <= 2000000);
    const data = local + 30 + length + u16(local + 28),
      finish = data + compressed;
    requireWord(finish <= start);
    let to = finish;
    if (flags & 8) {
      requireWord(to + 12 <= start);
      if (u32(to) === 0x08074b50) to += 4;
      requireWord(
        to + 12 <= start &&
          u32(to) === crc &&
          u32(to + 4) === compressed &&
          u32(to + 8) === size,
      );
      to += 12;
    } else
      requireWord(
        u32(local + 14) === crc &&
          u32(local + 18) === compressed &&
          u32(local + 22) === size,
      );
    parts.set(name, { name, start: data, end: finish, method, size, crc });
    ranges.push({ from: local, to });
    p = next;
  }
  requireWord(p === end);
  ranges.sort((a, b) => a.from - b.from);
  let cursor = 0;
  for (const r of ranges) {
    requireWord(r.from === cursor);
    cursor = r.to;
  }
  requireWord(cursor === start);
  return parts;
}

async function xmlPart(raw: ArrayBuffer, part?: Part) {
  requireWord(!!part);
  const packed = new Uint8Array(raw, part.start, part.end - part.start);
  let data: Uint8Array = packed;
  if (part.method === 8) {
    const reader = new Blob([packed])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"))
      .getReader();
    data = new Uint8Array(part.size);
    let offset = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        requireWord(offset + value.length <= part.size);
        data.set(value, offset);
        offset += value.length;
      }
      requireWord(offset === part.size);
    } finally {
      await reader.cancel();
    }
  }
  requireWord(CRC.buf(data) >>> 0 === part.crc);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  requireWord(!/<!DOCTYPE|<!ENTITY/i.test(text));
  return text;
}

function metadata(xml: string, types: boolean, root = false) {
  const parser = new SaxesParser({ xmlns: true });
  const ns =
    "http://schemas.openxmlformats.org/package/2006/" +
    (types ? "content-types" : "relationships");
  let depth = 0,
    main = 0;
  const ids = new Set<string>();
  parser.on("opentag", (tag) => {
    requireWord(tag.uri === ns && depth < 2);
    if (++depth === 1) {
      requireWord(tag.local === (types ? "Types" : "Relationships"));
      return;
    }
    const a = tag.attributes;
    if (types) {
      requireWord(tag.local === "Default" || tag.local === "Override");
      const type = a.ContentType?.value ?? "";
      requireWord(!!type && !/macro|vba|activex|oleobject/i.test(type));
      if (a.PartName?.value === "/word/document.xml") {
        requireWord(
          type ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
        );
        main++;
      }
      return;
    }
    const id = a.Id?.value,
      target = a.Target?.value ?? "",
      type = a.Type?.value ?? "";
    requireWord(
      tag.local === "Relationship" &&
        !!id &&
        !ids.has(id) &&
        (!a.TargetMode || a.TargetMode.value === "Internal") &&
        /^\/?[A-Za-z0-9_./-]+$/.test(target) &&
        !target.startsWith("//") &&
        !target.includes(".."),
    );
    ids.add(id);
    if (
      type ===
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
    ) {
      requireWord(root && /^\/?word\/document\.xml$/.test(target));
      main++;
    } else
      requireWord(
        /\/(?:styles|stylesWithEffects|settings|webSettings|fontTable|theme|numbering|extended-properties|core-properties|custom-properties)$/.test(
          type,
        ),
      );
  });
  parser.on("closetag", () => {
    depth--;
  });
  parser.write(xml).close();
  if (types || root) requireWord(main === 1);
}

export async function readWordXml(raw: ArrayBuffer) {
  try {
    const entries = directory(raw);
    metadata(await xmlPart(raw, entries.get("[Content_Types].xml")), true);
    metadata(await xmlPart(raw, entries.get("_rels/.rels")), false, true);
    const rels = entries.get("word/_rels/document.xml.rels");
    if (rels) metadata(await xmlPart(raw, rels), false);
    return await xmlPart(raw, entries.get("word/document.xml"));
  } catch {
    throw Error(
      "Cannot read this Word package. Use a plain OpenAudit DOCX with the original layout, without external links or embedded content.",
    );
  }
}
