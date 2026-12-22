import { validateRepresentations } from "./representations.ts";
import { validateRelated } from "./related.ts";
import { validateGroup } from "./group.ts";
import { identity } from "./quality.ts";
import { verifyFiling } from "./filing.ts";
import { checkQuality } from "./audit.ts";
import { validateEstimate } from "./estimates.ts";
import { validateReport } from "./reporting.ts";
import { validateClosing } from "./closing.ts";
import { validateConfirmation } from "./confirmations.ts";
import { validateRegister } from "./misstatements.ts";
import { validateLead } from "./leads.ts";
import { matchesRisk } from "./risk.ts";
import { validateEvaluation } from "./sampling.ts";
import { matchesLedger } from "./balance.ts";
import { checkRevisions, manifest, indexes, indexNames } from "./format.ts";
import JSZip from "jszip";
import { versioned, eventSchema, type Event } from "./core.ts";
import { hash, bytes, encode } from "./bytes.ts";
export async function snapshot(events: Event[]) {
  await verifyFiling(events);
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
  for (const [path, ids] of indexes(events))
    await add(path, new TextEncoder().encode(JSON.stringify(ids)));
  await add("audit-trail.jsonl", new TextEncoder().encode(lines.join("\n")));
  zip.file(
    "manifest.json",
    JSON.stringify(
      {
        version: events.some(
          (e) =>
            e.payload.kind === "representations" ||
            (e.payload.kind === "doc" && e.payload.value.representationPages),
        )
          ? "1.14"
          : events.some((e) => e.payload.kind === "related")
            ? "1.13"
            : events.some((e) => e.payload.kind === "group")
              ? "1.12"
              : events.some((e) => e.payload.kind === "filing")
                ? "1.11"
                : events.some((e) => e.payload.kind === "quality")
                  ? "1.10"
                  : events.some(
                        (e) =>
                          e.payload.kind === "estimate" ||
                          (e.payload.kind === "report" && e.payload.estimates),
                      )
                    ? "1.9"
                    : events.some((e) => e.payload.kind === "report")
                      ? "1.8"
                      : events.some((e) => e.payload.kind === "closing")
                        ? "1.7"
                        : events.some(
                              (e) =>
                                e.payload.kind === "letter" ||
                                e.payload.kind === "confirmation" ||
                                (e.payload.kind === "doc" &&
                                  e.payload.value.confirmationPages),
                            )
                          ? "1.6"
                          : events.some((e) => e.payload.kind === "register")
                            ? "1.5"
                            : events.some((e) => e.payload.kind === "lead")
                              ? "1.4"
                              : events.some((e) => e.payload.kind === "risk")
                                ? "1.3"
                                : events.some(
                                      (e) => e.payload.kind === "evaluation",
                                    )
                                  ? "1.2"
                                  : events.some(
                                        (e) => e.payload.kind === "balance",
                                      )
                                    ? "1.1"
                                    : "1.0",
        engagement: events[0].eng,
        files: paths,
      },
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
      (!indexNames.has(f.name) &&
        !/^(financials\/[a-f0-9-]+\.parquet|manifest\.json|audit-trail\.jsonl|evidence\/originals\/[a-f0-9-]+\.pdf)$/.test(
          f.name,
        ))
    )
      throw Error("Invalid archive entry");
  }
  const m = JSON.parse(await zip.file("manifest.json")!.async("text"));
  if (
    ![
      "0.1",
      "0.2",
      "1.0",
      "1.1",
      "1.2",
      "1.3",
      "1.4",
      "1.5",
      "1.6",
      "1.7",
      "1.8",
      "1.9",
      "1.10",
      "1.11",
      "1.12",
      "1.13",
      "1.14",
    ].includes(m.version)
  )
    throw Error("Unsupported format");
  manifest.parse(m);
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
  checkRevisions(events);
  const index = [
    "1.0",
    "1.1",
    "1.2",
    "1.3",
    "1.4",
    "1.5",
    "1.6",
    "1.7",
    "1.8",
    "1.9",
    "1.10",
    "1.11",
    "1.12",
    "1.13",
    "1.14",
  ].includes(m.version)
    ? indexes(events)
    : new Map<string, string[]>();
  for (const [path, expected] of index) {
    const actual = JSON.parse(new TextDecoder().decode(await get(path)));
    if (JSON.stringify(actual) !== JSON.stringify(expected))
      throw Error("Invalid event index");
  }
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
    Object.keys(m.files).length !== index.size + docs.size + ledgers + 1 ||
    Object.values(zip.files).filter((f) => !f.dir).length !==
      index.size + docs.size + ledgers + 2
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
        ![
          "decision",
          "paper",
          "threshold",
          "balance",
          "evaluation",
          "risk",
          "lead",
          "register",
          "closing",
          "report",
          "estimate",
          "group",
          "related",
          "representations",
          "confirmation",
        ].includes(byId.get(p.revision)?.payload.kind || "")) ||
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
      (p.kind === "sample" &&
        (p.selected.length !== p.size ||
          p.count < p.size ||
          p.selected.some((id) => !rows.has(id)) ||
          (p.method !== "Monetary unit" &&
            new Set(p.selected).size !== p.size))) ||
      (p.kind === "checkpoint" &&
        p.basis.some((id) => !byId.has(id) || id === e.id)) ||
      (p.kind === "decision" &&
        (!rows.has(e.target) || p.value.links.some((l) => !docs.has(l.doc)))) ||
      (p.kind === "review" && targets.get(p.revision) !== e.target)
    )
      throw Error("Broken reference");
    if (
      (p.kind === "letter" ||
        p.kind === "confirmation" ||
        (p.kind === "doc" && p.value.confirmationPages)) &&
      ![
        "1.6",
        "1.7",
        "1.8",
        "1.9",
        "1.10",
        "1.11",
        "1.12",
        "1.13",
        "1.14",
      ].includes(m.version)
    )
      throw Error("Confirmations require format 1.6");
    if (p.kind === "confirmation") validateConfirmation(e, byId);
    if (
      (p.kind === "estimate" || (p.kind === "report" && p.estimates)) &&
      !["1.9", "1.10", "1.11", "1.12", "1.13", "1.14"].includes(m.version)
    )
      throw Error("Estimates require format 1.9");
    if (p.kind === "quality") {
      if (!["1.10", "1.11", "1.12", "1.13", "1.14"].includes(m.version))
        throw Error("Quality review requires format 1.10");
      checkQuality(e, byId);
    }
    if (
      p.kind === "representations" ||
      (p.kind === "doc" && p.value.representationPages)
    ) {
      if (m.version !== "1.14")
        throw Error("Written representations require format 1.14");
      if (p.kind === "representations") validateRepresentations(e, byId);
    }
    if (p.kind === "related") {
      if (!["1.13", "1.14"].includes(m.version))
        throw Error("Related parties require format 1.13");
      validateRelated(e, byId);
    }
    if (p.kind === "group") {
      if (!["1.12", "1.13", "1.14"].includes(m.version))
        throw Error("Group audit requires format 1.12");
      validateGroup(e, byId);
    }
    if (p.kind === "estimate") validateEstimate(e, byId);
    if (p.kind === "report") {
      if (
        !["1.8", "1.9", "1.10", "1.11", "1.12", "1.13", "1.14"].includes(
          m.version,
        )
      )
        throw Error("Reporting requires format 1.8");
      validateReport(e, byId);
    }
    if (p.kind === "closing") {
      if (
        !["1.7", "1.8", "1.9", "1.10", "1.11", "1.12", "1.13", "1.14"].includes(
          m.version,
        )
      )
        throw Error("Finalisation requires format 1.7");
      validateClosing(e, byId);
    }
    if (p.kind === "register") {
      if (
        ![
          "1.5",
          "1.6",
          "1.7",
          "1.8",
          "1.9",
          "1.10",
          "1.11",
          "1.12",
          "1.13",
          "1.14",
        ].includes(m.version)
      )
        throw Error("Register requires format 1.5");
      validateRegister(e, byId);
    }
    if (p.kind === "lead") {
      if (
        ![
          "1.4",
          "1.5",
          "1.6",
          "1.7",
          "1.8",
          "1.9",
          "1.10",
          "1.11",
          "1.12",
          "1.13",
          "1.14",
        ].includes(m.version)
      )
        throw Error("Lead schedules require format 1.4");
      validateLead(e, byId);
    }
    if (
      p.kind === "risk" &&
      ![
        "1.3",
        "1.4",
        "1.5",
        "1.6",
        "1.7",
        "1.8",
        "1.9",
        "1.10",
        "1.11",
        "1.12",
        "1.13",
        "1.14",
      ].includes(m.version)
    )
      throw Error("Risk register requires format 1.3");
    if (
      p.kind === "paper" &&
      p.response &&
      !matchesRisk(p, byId.get(p.response.revision))
    )
      throw Error("Invalid audit programme link");
    if (p.kind === "evaluation") {
      if (
        ![
          "1.2",
          "1.3",
          "1.4",
          "1.5",
          "1.6",
          "1.7",
          "1.8",
          "1.9",
          "1.10",
          "1.11",
          "1.12",
          "1.13",
          "1.14",
        ].includes(m.version)
      )
        throw Error("Sample evaluation requires format 1.2");
      await validateEvaluation(e, byId);
    }
    if (p.kind === "review") {
      const original = byId.get(p.revision);
      if (
        (original?.payload.kind === "group" ||
          original?.payload.kind === "related" ||
          original?.payload.kind === "representations") &&
        (!original.payload.ready ||
          !p.text.trim() ||
          !identity(e.by) ||
          identity(e.by) === identity(original.by))
      )
        throw Error("Invalid " + original.payload.kind + " review");
      if (
        (original?.payload.kind === "confirmation" ||
          original?.payload.kind === "estimate" ||
          original?.payload.kind === "report" ||
          original?.payload.kind === "closing" ||
          original?.payload.kind === "register" ||
          original?.payload.kind === "lead" ||
          original?.payload.kind === "risk" ||
          (original?.payload.kind === "paper" && original.payload.response)) &&
        (!original.payload.ready || !p.text.trim() || original.by === e.by)
      )
        throw Error("Invalid " + original.payload.kind + " review");
      if (
        original?.payload.kind === "evaluation" &&
        (!original.payload.ready || !p.text.trim() || e.by === original.by)
      )
        throw Error("Invalid sample evaluation review");
    }
    if (p.kind === "balance") {
      const ledger = byId.get(e.target)?.payload;
      if (
        ![
          "1.1",
          "1.2",
          "1.3",
          "1.4",
          "1.5",
          "1.6",
          "1.7",
          "1.8",
          "1.9",
          "1.10",
          "1.11",
          "1.12",
          "1.13",
          "1.14",
        ].includes(m.version) ||
        ledger?.kind !== "ledger" ||
        !matchesLedger(p, ledger)
      )
        throw Error("Invalid trial balance reference or control totals");
    }
    if (
      p.kind === "review" &&
      byId.get(p.revision)?.payload.kind === "balance" &&
      (!p.text.trim() || e.by === byId.get(p.revision)?.by)
    )
      throw Error("Invalid trial balance review");
    if (p.kind === "ledger") {
      const raw = await get("financials/" + e.id + ".parquet");
      if (raw.length > 20000000 || (await hash(raw)) !== p.hash)
        throw Error("Ledger mismatch");
      p.data = encode(raw);
    }
    if (p.kind === "doc") {
      const path = "evidence/originals/" + e.target + ".pdf";
      const raw = await get(path);
      if (raw.length > 20000000 || m.files[path] !== p.value.hash)
        throw Error("PDF mismatch");
      p.value.data = encode(raw);
    }
  }
  if (
    events.some((e) => e.payload.kind === "filing") &&
    !["1.11", "1.12", "1.13", "1.14"].includes(m.version)
  )
    throw Error("Filing requires format 1.11");
  await verifyFiling(events);
  return events;
}
