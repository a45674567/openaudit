import { checkDigitalTaxonomies } from "./digital-review.ts";
import { validateWorkbenchLinks } from "./workbench-links.ts";
import { validateSettlements } from "./settlement.ts";
import { storedEntries } from "./archive-envelope.ts";
import { validateProcedures } from "./procedures.ts";
import { validateGovernance } from "./governance.ts";
import { validateClaims } from "./claims.ts";
import { validateLaws } from "./laws.ts";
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
// Use the lowest compatible version, including features in superseded drafts.
const introduced: Partial<Record<Event["payload"]["kind"], number>> = {
  balance: 1,
  evaluation: 2,
  risk: 3,
  lead: 4,
  register: 5,
  letter: 6,
  confirmation: 6,
  closing: 7,
  report: 8,
  estimate: 9,
  quality: 10,
  filing: 11,
  group: 12,
  related: 13,
  representations: 14,
  laws: 15,
  claims: 16,
  services: 20,
  procedures: 20,
  governance: 17,
};
function needsContracts(p: Event["payload"]) {
  return (
    (p.kind === "doc" && p.value.contractPages) ||
    ((p.kind === "claims" || p.kind === "laws") && p.contracts)
  );
}
function archiveVersion(events: Event[]) {
  let minor = 0;
  for (const { payload: p } of events) {
    if (needsContracts(p)) minor = Math.max(minor, 21);
    minor = Math.max(minor, introduced[p.kind] ?? 0);
    if (p.kind === "report") {
      if (p.services || p.procedures) minor = Math.max(minor, 20);
      if (p.otherInformation) minor = Math.max(minor, 19);
      if (p.kam) minor = Math.max(minor, 18);
      if (p.estimates) minor = Math.max(minor, 9);
    }
    if (p.kind === "doc") {
      if (p.value.servicePages) minor = Math.max(minor, 20);
      if (p.value.annualPages) minor = Math.max(minor, 19);
      if (p.value.communicationPages) minor = Math.max(minor, 17);
      if (p.value.claimPages) minor = Math.max(minor, 16);
      if (p.value.representationPages) minor = Math.max(minor, 14);
      if (p.value.confirmationPages) minor = Math.max(minor, 6);
    }
  }
  return "1." + minor;
}
function inventory(events: Event[], files: Record<string, string>) {
  return (
    [
      "OpenAudit 2.0",
      "Sequence\tEvent\tKind\tTarget",
      ...events.map((e, i) =>
        [i + 1, e.id, e.payload.kind, e.target].join("\t"),
      ),
      "SHA256\tFile",
      ...Object.keys(files)
        .filter((k) => k !== "integrity/inventory.txt")
        .sort()
        .map((k) => files[k] + "\t" + k),
    ].join("\n") + "\n"
  );
}

export async function snapshot(events: Event[], v2 = false) {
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
  if (v2)
    await add(
      "integrity/inventory.txt",
      new TextEncoder().encode(inventory(events, paths)),
    );
  zip.file(
    "manifest.json",
    JSON.stringify(
      {
        version: v2 ? "2.0" : archiveVersion(events),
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
  return (await inspectArchive(file)).events;
}

export async function inspectArchive(file: File, lossless = false) {
  if (file.size > 200000000) throw Error("Package over 200 MB");
  const raw = await file.arrayBuffer();
  const names = storedEntries(raw);
  const zip = await JSZip.loadAsync(raw);
  if (
    names.size !== Object.keys(zip.files).length ||
    Object.keys(zip.files).some((name) => !names.has(name))
  )
    throw Error("Ambiguous archive entry");

  for (const f of Object.values(zip.files)) {
    if (f.dir) continue;
    if (
      f.unsafeOriginalName !== f.name ||
      (f.name !== "integrity/inventory.txt" &&
        !indexNames.has(f.name) &&
        !/^(financials\/[a-f0-9-]+\.parquet|manifest\.json|audit-trail\.jsonl|evidence\/originals\/[a-f0-9-]+\.pdf)$/.test(
          f.name,
        ))
    )
      throw Error("Invalid archive entry");
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const m = JSON.parse(
    decoder.decode(await zip.file("manifest.json")!.async("uint8array")),
  );
  if (!manifest.shape.version.safeParse(m.version).success)
    throw Error("Unsupported format");
  manifest.parse(m);
  const v2 = m.version === "2.0";
  const minor = v2
    ? 21
    : m.version.startsWith("1.")
      ? Number(m.version.slice(2))
      : -1;
  const get = async (path: string) => {
    const raw = new Uint8Array(await zip.file(path)!.async("uint8array"));
    if ((await hash(raw)) !== m.files[path])
      throw Error("Fingerprint mismatch");
    return raw;
  };
  const events = decoder
    .decode(await get("audit-trail.jsonl"))
    .split("\n")
    .map((s) => {
      const source = JSON.parse(s);
      const e = eventSchema.parse(source);
      const p = e.payload;
      if (
        (p.kind === "doc" && p.value.data !== "") ||
        (p.kind === "ledger" && p.data !== "")
      )
        throw Error("Inline attachment in portable history");
      if (lossless && !sameJSON(source, e))
        throw Error(
          "Conversion would change event fields. Keep the original and use a compatible reader.",
        );
      return e;
    });
  if (
    v2 &&
    decoder.decode(await get("integrity/inventory.txt")) !==
      inventory(events, m.files)
  )
    throw Error("Invalid integrity inventory");
  checkRevisions(events);
  const index = minor >= 0 ? indexes(events) : new Map<string, string[]>();
  for (const [path, expected] of index) {
    const actual = JSON.parse(decoder.decode(await get(path)));
    if (JSON.stringify(actual) !== JSON.stringify(expected))
      throw Error("Invalid event index");
  }
  const ledgers = events.filter((e) => e.payload.kind === "ledger").length;
  validateSettlements(events);
  validateWorkbenchLinks(events);
  const byId = new Map(events.map((e) => [e.id, e]));
  await checkDigitalTaxonomies(events, byId);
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
    Object.keys(m.files).length !==
      index.size + docs.size + ledgers + 1 + Number(v2) ||
    Object.values(zip.files).filter((f) => !f.dir).length !==
      index.size + docs.size + ledgers + 2 + Number(v2)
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
          "laws",
          "claims",
          "services",
          "procedures",
          "governance",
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
      minor < 6
    )
      throw Error("Confirmations require format 1.6");
    if (p.kind === "confirmation") validateConfirmation(e, byId);
    if (
      (p.kind === "estimate" || (p.kind === "report" && p.estimates)) &&
      minor < 9
    )
      throw Error("Estimates require format 1.9");
    if (
      minor < 20 &&
      (p.kind === "services" ||
        p.kind === "procedures" ||
        (p.kind === "doc" && p.value.servicePages) ||
        (p.kind === "report" && (p.services || p.procedures)))
    )
      throw Error(
        "Service organisations and analytical procedures require format 1.20",
      );
    if (p.kind === "services" || p.kind === "procedures")
      validateProcedures(e, byId);
    if (
      minor < 19 &&
      ((p.kind === "doc" && p.value.annualPages) ||
        (p.kind === "report" && p.otherInformation))
    )
      throw Error("Other information requires format 1.19");
    if (p.kind === "quality") {
      if (minor < 10) throw Error("Quality review requires format 1.10");
      checkQuality(e, byId);
    }
    if (
      p.kind === "representations" ||
      (p.kind === "doc" && p.value.representationPages)
    ) {
      if (minor < 14)
        throw Error("Written representations require format 1.14");
      if (p.kind === "representations") validateRepresentations(e, byId);
    }
    if (
      p.kind === "governance" ||
      (p.kind === "doc" && p.value.communicationPages)
    ) {
      if (minor < 17) throw Error("Governance requires format 1.17");
      if (p.kind === "governance") validateGovernance(e, byId);
    }
    if (p.kind === "claims" || (p.kind === "doc" && p.value.claimPages)) {
      if (minor < 16) throw Error("Claims require format 1.16");
      if (p.kind === "claims") validateClaims(e, byId);
    }
    if (minor < 21 && needsContracts(p))
      throw Error("Contracts require format 1.21");
    if (p.kind === "laws") {
      if (minor < 15) throw Error("Laws require format 1.15");
      validateLaws(e, byId);
    }
    if (p.kind === "related") {
      if (minor < 13) throw Error("Related parties require format 1.13");
      validateRelated(e, byId);
    }
    if (p.kind === "group") {
      if (minor < 12) throw Error("Group audit requires format 1.12");
      validateGroup(e, byId);
    }
    if (p.kind === "estimate") validateEstimate(e, byId);
    if (p.kind === "report") {
      if (minor < 8) throw Error("Reporting requires format 1.8");
      if (p.kam && minor < 18)
        throw Error("Key audit matters require format 1.18");
      validateReport(e, byId);
    }
    if (p.kind === "closing") {
      if (minor < 7) throw Error("Finalisation requires format 1.7");
      validateClosing(e, byId);
    }
    if (p.kind === "register") {
      if (minor < 5) throw Error("Register requires format 1.5");
      validateRegister(e, byId);
    }
    if (p.kind === "lead") {
      if (minor < 4) throw Error("Lead schedules require format 1.4");
      validateLead(e, byId);
    }
    if (p.kind === "risk" && minor < 3)
      throw Error("Risk register requires format 1.3");
    if (
      p.kind === "paper" &&
      p.response &&
      !matchesRisk(p, byId.get(p.response.revision))
    )
      throw Error("Invalid audit programme link");
    if (p.kind === "evaluation") {
      if (minor < 2) throw Error("Sample evaluation requires format 1.2");
      await validateEvaluation(e, byId);
    }
    if (p.kind === "review") {
      const original = byId.get(p.revision);
      if (
        (original?.payload.kind === "group" ||
          original?.payload.kind === "related" ||
          original?.payload.kind === "representations" ||
          original?.payload.kind === "laws" ||
          original?.payload.kind === "claims" ||
          original?.payload.kind === "governance" ||
          original?.payload.kind === "services" ||
          original?.payload.kind === "procedures") &&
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
      if (minor < 1 || ledger?.kind !== "ledger" || !matchesLedger(p, ledger))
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
  if (events.some((e) => e.payload.kind === "filing") && minor < 11)
    throw Error("Filing requires format 1.11");
  await verifyFiling(events);
  return { events, version: m.version as string };
}

// Event key order is not significant. Compare one record at a time to avoid
// allocating another copy of an entire engagement or its base64 attachments.
function sameJSON(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && Number.isInteger(a) && !Number.isSafeInteger(a))
    return false;
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const left = a as Record<string, unknown>,
    right = b as Record<string, unknown>;
  const present = (obj: Record<string, unknown>) =>
    Object.keys(obj).filter((k) => obj[k] !== undefined);
  const keys = present(left);
  return (
    keys.length === present(right).length &&
    keys.every((k) => Object.hasOwn(right, k) && sameJSON(left[k], right[k]))
  );
}
export async function verifyCopy(events: Event[]) {
  const data = new Uint8Array(await snapshot(events, true));
  const copy = await inspectArchive(new File([data], "verified.audit"), true);
  if (
    copy.version !== "2.0" ||
    copy.events.length !== events.length ||
    copy.events.some((e, i) => !sameJSON(events[i], e))
  )
    throw Error("Converted records differ from the original.");
  return data;
}
