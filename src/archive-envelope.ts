// The portable format uses a single, stored ZIP. Inspect the directory before
// JSZip collapses duplicate paths or materialises file contents.
export function storedEntries(raw: ArrayBuffer) {
  const view = new DataView(raw);
  const u16 = (i: number) => view.getUint16(i, true);
  const u32 = (i: number) => view.getUint32(i, true);
  function require(ok: boolean) {
    if (!ok) throw Error("Invalid stored ZIP structure");
  }
  let end = raw.byteLength - 22;
  const floor = Math.max(0, end - 65535);
  while (end >= floor && u32(end) !== 0x06054b50) end--;
  require(end >= floor && end + 22 + u16(end + 20) === raw.byteLength);
  const count = u16(end + 10),
    start = u32(end + 16);
  require(
    u32(end + 4) === 0 &&
      count > 0 &&
      count === u16(end + 8) &&
      start + u32(end + 12) === end,
  );
  let offset = start,
    total = 0;
  const names = new Set<string>();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const ranges: { from: number; to: number }[] = [];
  for (let i = 0; i < count; i++) {
    require(offset + 46 <= end && u32(offset) === 0x02014b50);
    const flags = u16(offset + 8),
      size = u32(offset + 24),
      length = u16(offset + 28),
      local = u32(offset + 42);
    const next = offset + 46 + length + u16(offset + 30) + u16(offset + 32);
    require(
      next <= end && length > 0 && length <= 256 && u16(offset + 34) === 0,
    );
    // Only UTF-8 and optional data descriptors are supported. For stored
    // records the compressed size must equal the original size.
    require(
      (flags & ~0x808) === 0 &&
        u16(offset + 10) === 0 &&
        size === u32(offset + 20),
    );
    total += size;
    require(
      total <= 200000000 &&
        local + 30 + length <= start &&
        u32(local) === 0x04034b50,
    );
    require(
      u16(local + 6) === flags &&
        u16(local + 8) === 0 &&
        u16(local + 26) === length,
    );
    if (!(flags & 8))
      require(u32(local + 18) === size && u32(local + 22) === size);
    const name = decoder.decode(new Uint8Array(raw, offset + 46, length));
    require(
      /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\/?$/.test(name) &&
        !name.split("/").some((s) => s === "." || s === "..") &&
        !names.has(name),
    );
    require(name === decoder.decode(new Uint8Array(raw, local + 30, length)));
    if (name.endsWith("/")) require(size === 0);
    names.add(name);
    const to = local + 30 + length + u16(local + 28) + size;
    require(to <= start);
    ranges.push({ from: local, to });
    offset = next;
  }
  require(offset === end);
  ranges.sort((a, b) => a.from - b.from);
  for (let i = 1; i < ranges.length; i++)
    require(ranges[i - 1].to <= ranges[i].from);
  return names;
}
