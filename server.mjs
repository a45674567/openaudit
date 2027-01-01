import {
  specialistEvent,
  replayMatches as specialistMatches,
} from "./src/specialist-review.ts";
import { assessed, disclosureAuthor } from "./src/disclosure-impact.ts";
import {
  comparativeKey,
  comparativeEvent,
  replayMatches,
} from "./src/comparative-review.ts";
import {
  digitalKey,
  digitalRecord,
  checkDigitalTaxonomies,
} from "./src/digital-review.ts";
import { wordEvent, returnRecord } from "./src/returned.ts";
import { componentService, reservedOrigin } from "./server/components.mjs";
import { programmeKey } from "./src/programme.ts";
import {
  authorityKey,
  instruction,
  inventoryHash,
  permanent,
  preparePeriod,
} from "./src/rollover.ts";
import {
  hasWorkbenchLinks,
  resolutionKey,
  validateWorkbenchLinks,
} from "./src/workbench-links.ts";
import { hasSettlement, validateSettlements } from "./src/settlement.ts";
import { permitted, verifyFiling } from "./src/filing.ts";
import { filingId } from "./src/filing-schema.ts";
import { firmService } from "./server/firm.mjs";
import { reviewIssue, standards } from "./src/standards.ts";
import { checkQuality, readiness } from "./src/audit.ts";
import { canRecordQuality, identity } from "./src/quality.ts";
import {
  representationRefs,
  validateRepresentations,
} from "./src/representations.ts";
import {
  registerRefs as procedureRefs,
  validateProcedures,
} from "./src/procedures.ts";
import { governanceRefs, validateGovernance } from "./src/governance.ts";
import { claimsRefs, validateClaims } from "./src/claims.ts";
import { lawsRefs, validateLaws } from "./src/laws.ts";
import { relatedRefs, validateRelated } from "./src/related.ts";
import { groupRefs, validateGroup } from "./src/group.ts";
import { validateEstimate } from "./src/estimates.ts";
import { reportRefs, validateReport } from "./src/reporting.ts";
import { closingRefs, validateClosing } from "./src/closing.ts";
import { confirmationRefs, validateConfirmation } from "./src/confirmations.ts";
import { references, validateRegister } from "./src/misstatements.ts";
import { validateLead } from "./src/leads.ts";
import { matchesRisk } from "./src/risk.ts";
import { validateEvaluation } from "./src/sampling.ts";
import { matchesLedger } from "./src/balance.ts";
import { draftIndex } from "./server/merge.mjs";
import { collaboration } from "./server/devices.mjs";
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { openDatabase } from "./server/database.mjs";
import { resolve, extname } from "node:path";
import { createHash } from "node:crypto";
import { receiptKey, checkReceipt } from "./src/intake.ts";
import { details as extraction, extractionKey } from "./src/extraction.ts";
import { event, eventSchema, versioned } from "./src/core.ts";
if (process.argv.includes("--help")) {
  console.log(
    "Usage: node server.mjs [--help] [--version] [--check-config] [--require-existing]\nServe OpenAudit. Configure HOST, PORT, AUDIT_DB, AUDIT_USERS and AUDIT_ORIGINS in the environment.",
  );
  process.exit();
}
if (process.argv.includes("--version")) {
  console.log("OpenAudit 0.105.0");
  process.exit();
}
import { authorize, storage, settings } from "./server/access.mjs";
import { transfers } from "./server/transfer.mjs";
import { clientService } from "./server/portal.mjs";
const { hardened, offlineHours, origins } = settings;
if (process.argv.includes("--check-config")) {
  console.log(
    JSON.stringify({
      mode: settings.mode,
      accounts: settings.users.length,
      authentication: settings.jwks ? "OIDC" : "static",
      encrypted: !!settings.key,
      offlineHours,
      originCount: origins.length,
    }),
  );
  process.exit();
}
const recovering = process.argv.includes("--require-existing");
if (
  recovering &&
  !process.env.AUDIT_POSTGRES &&
  !statSync(process.env.AUDIT_DB || "audit.sqlite", {
    throwIfNoEntry: false,
  })?.isFile()
)
  throw Error("Recovery requires an existing SQLite file");
const db = await openDatabase();
if (recovering) {
  // Refuse to initialise missing tables or a new key marker after a restore.
  for (const table of [
    "settings",
    "changes",
    "requests",
    "drafts",
    "transfer_parts",
    "firm_records",
  ])
    await db.prepare("SELECT 1 FROM " + table + " LIMIT 0").get();
  if (
    !(await db
      .prepare("SELECT value FROM settings WHERE name='protection'")
      .get())
  )
    throw Error("Missing protection marker in recovered store");
}
db.exec(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS changes(seq INTEGER PRIMARY KEY,eng TEXT,id TEXT UNIQUE,actor TEXT,event TEXT);CREATE INDEX IF NOT EXISTS room ON changes(eng,seq)",
);
const protection = await storage(db),
  { encrypt, decrypt } = protection,
  portal = clientService(db, protection, { users: settings.users, intake });
const existingRow = db.prepare(
  "SELECT actor,event FROM changes WHERE id=? AND eng=?",
);
async function get(id, eng) {
  const record = await existingRow.get(id, eng);
  if (record) record.event = decrypt(record.event, eng + id + record.actor);
  return record;
}
const files = transfers(db, protection, get);
const firmSync = firmService(db, protection, offlineHours);
const put = db.prepare(
  "INSERT INTO changes(eng,id,actor,event) VALUES(?,?,?,?)",
);
const merge = draftIndex(db, get, (e) =>
  put.run(e.eng, e.id, e.by, encrypt(JSON.stringify(e), e.eng + e.id + e.by)),
);
const firstChange = db.prepare(
  "SELECT id FROM changes WHERE eng=? ORDER BY seq LIMIT 1",
);
const revisions = db.prepare("SELECT id FROM drafts WHERE eng=? AND target=?");
const devices = collaboration(db, protection, settings.users);
const checkpoint = db.prepare("SELECT id FROM changes WHERE eng=? AND seq=?");
const changes = db.prepare(
  "SELECT seq,id,actor,event FROM changes WHERE eng=? AND seq>? ORDER BY seq LIMIT 256",
);
const components = componentService(settings.components, {
  firstChange,
  checkpoint,
  latestChange: db.prepare(
    "SELECT seq,id FROM changes WHERE eng=? ORDER BY seq DESC LIMIT 1",
  ),
  get,
  put,
  merge,
  encrypt,
  historyFor,
});
const types = {
  ".txt": "text/plain",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};
createServer(async (req, res) => {
  const reply = (status, data = {}) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  );
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  try {
    if (
      ![
        "/api/devices",
        "/api/reservations",
        "/api/firm",
        "/api/sync",
        "/api/rollover",
        "/api/requests",
        "/api/profile",
        "/api/component",
        "/api/transfer",
      ].includes(req.url)
    ) {
      if (
        req.method !== "GET" ||
        !/^\/[a-zA-Z0-9_./-]*$/.test(req.url) ||
        req.url.includes("..")
      )
        return reply(404);
      const path = resolve(
        "dist" + (req.url === "/" ? "/index.html" : req.url),
      );
      if (!statSync(path, { throwIfNoEntry: false })?.isFile())
        return reply(404);
      res.setHeader(
        "Content-Type",
        types[extname(path)] || "application/octet-stream",
      );
      createReadStream(path).pipe(res);
      return;
    }
    res.setHeader("Vary", "Origin");
    if (
      hardened &&
      req.headers.origin !== undefined &&
      !origins.includes(req.headers.origin)
    )
      return reply(403);
    if (origins.includes(req.headers.origin)) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader(
        "Access-Control-Allow-Headers",
        "authorization,content-type,x-openaudit-vault",
      );
      res.setHeader("Access-Control-Allow-Methods", "POST");
    }
    if (req.method === "OPTIONS") return reply(204);
    if (req.headersDistinct.authorization?.length !== 1)
      return reply(403, { denied: true });
    const user = await authorize(req.headers.authorization);
    if (!user || req.method !== "POST" || (await devices.blocked(user)))
      return reply(403, { denied: true, credential: true });
    if (req.url === "/api/profile")
      return reply(200, {
        name: user.name,
        role: user.role,
        device: user.device,
        ...(user.deviceAdmin === true ? { deviceAdmin: true } : {}),
        reservations: true,
        atomicIntake: true,
        engagements: user.engagements,
        ...(user.componentWorkspaces
          ? {
              componentLinks: user.componentWorkspaces.map((id) => {
                const link = settings.components.get(id);
                return user.role === "manager"
                  ? link
                  : {
                      workspace: id,
                      code: link.code,
                      name: link.name,
                      period: link.period,
                    };
              }),
            }
          : {}),
        componentChecks: true,
        digitalReviews: true,
        comparativeReviews: true,
        disclosureReturns: true,
        specialistReviews: true,
        wordReturns: true,
        contracts: true,
        programmes: true,
        methodologies: true,
        methodologyPeriods: true,
        hardened,
      });
    if (user.role === "client" && req.url !== "/api/requests")
      return reply(403);
    // A client capability check prevents accidental plaintext caching by old
    // clients. This is not remote attestation of the device or its storage.
    if (
      hardened &&
      user.role !== "client" &&
      req.headers["x-openaudit-vault"] !== "unlocked"
    )
      return reply(428, { vaultRequired: true });
    if (
      req.headers["content-encoding"] &&
      req.headers["content-encoding"] !== "identity"
    )
      return reply(415);
    if (Number(req.headers["content-length"]) > 30000000) return reply(413);
    let size = 0,
      parts = [];
    for await (const chunk of req) {
      if ((size += chunk.length) > 30000000) return reply(413);
      parts.push(chunk);
    }
    const body = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts)),
    );
    if (req.url === "/api/devices") {
      const result = await devices.administer(
        user,
        body,
        (status, data = {}) => ({ status, data }),
      );
      return reply(result.status, result.data);
    }
    if (req.url === "/api/firm") {
      if (await devices.blocked(user))
        return reply(403, { denied: true, credential: true });
      const result = await firmSync(user, body);
      return reply(result.status, result.data);
    }
    if (typeof body.eng !== "string" || !user.engagements.includes(body.eng))
      return reply(403, { denied: true });
    if (req.url === "/api/rollover") {
      if (
        user.role !== "manager" ||
        settings.components.has(body.eng) ||
        settings.components.has(body.destination) ||
        !user.engagements.includes(body.destination)
      )
        return reply(403);
      const command = instruction.parse(body);
      const result = await db.rollover(
        command.eng,
        command.destination,
        user,
        async () => {
          if (await devices.blocked(user)) throw Error("Access withdrawn");
          if (!(await components.permitted(command.eng))) return;
          const history = await historyFor(command.eng);
          if (
            !history.length ||
            (await inventoryHash(history)) !== command.snapshot
          )
            return;
          return preparePeriod(history, user.name, command);
        },
        async (next) => {
          if (!next) return { status: 409, data: { stale: true } };
          if (await firstChange.get(command.destination))
            return { status: 409, data: { occupied: true } };
          for (const e of next)
            await put.run(
              e.eng,
              e.id,
              user.name,
              encrypt(JSON.stringify(e), e.eng + e.id + user.name),
            );
          await merge(command.destination, next.slice(1));
          return {
            status: 201,
            data: { destination: command.destination, root: next[0].id },
          };
        },
      );
      return reply(result.status, result.data);
    }
    const result = await db
      .transaction(body.eng, user, (inspect) =>
        dispatch(req.url, user, body, inspect),
      )
      .catch((err) => {
        // A projection made inside a rolled-back transaction is not reusable.
        components.invalidate(body.eng);
        throw err;
      });
    reply(result.status, result.data);
  } catch {
    reply(400);
  }
}).listen(
  Number(process.env.PORT || 4173),
  process.env.HOST || "127.0.0.1",
  function () {
    const bound = process.env.PORT === "0" ? " " + this.address().port : "";
    console.log("OpenAudit server ready" + bound);
  },
);

// Read referenced events in bounded batches within the active engagement.
async function checkReferences(e) {
  const p = e.payload;
  const ids =
    p.kind === "services" || p.kind === "procedures"
      ? procedureRefs(p)
      : p.kind === "governance"
        ? governanceRefs(p)
        : p.kind === "claims"
          ? claimsRefs(p)
          : p.kind === "laws"
            ? lawsRefs(p)
            : p.kind === "representations"
              ? representationRefs(p)
              : p.kind === "related"
                ? relatedRefs(p)
                : p.kind === "group"
                  ? groupRefs(p)
                  : p.kind === "estimate"
                    ? p.paper
                      ? [p.paper]
                      : []
                    : p.kind === "report"
                      ? reportRefs(p)
                      : p.kind === "closing"
                        ? closingRefs(p)
                        : p.kind === "confirmation"
                          ? [e.target, ...confirmationRefs(p)]
                          : p.kind === "register"
                            ? [e.target, ...references(p)]
                            : p.kind === "lead"
                              ? [
                                  ...new Set([
                                    p.balance,
                                    p.ledger,
                                    ...p.notes.flatMap((n) => n.papers),
                                  ]),
                                ]
                              : [
                                  ...new Set([
                                    e.target,
                                    ...p.members,
                                    ...p.tests.flatMap((t) =>
                                      t.revision ? [t.revision] : [],
                                    ),
                                  ]),
                                ];
  const byId = new Map();
  for (let offset = 0; offset < ids.length; offset += 256) {
    const slice = ids.slice(offset, offset + 256);
    const records = await db
      .prepare(
        "SELECT id,actor,event FROM changes WHERE eng=? AND id IN (" +
          slice.map(() => "?").join(",") +
          ")",
      )
      .all(e.eng, ...slice);
    for (const row of records)
      byId.set(
        row.id,
        JSON.parse(decrypt(row.event, e.eng + row.id + row.actor)),
      );
  }
  if (p.kind === "services" || p.kind === "procedures")
    validateProcedures(e, byId);
  else if (p.kind === "governance") validateGovernance(e, byId);
  else if (p.kind === "claims") validateClaims(e, byId);
  else if (p.kind === "laws") validateLaws(e, byId);
  else if (p.kind === "representations") validateRepresentations(e, byId);
  else if (p.kind === "related") validateRelated(e, byId);
  else if (p.kind === "group") validateGroup(e, byId);
  else if (p.kind === "estimate") validateEstimate(e, byId);
  else if (p.kind === "report") validateReport(e, byId);
  else if (p.kind === "closing") validateClosing(e, byId);
  else if (p.kind === "confirmation") validateConfirmation(e, byId);
  else if (p.kind === "register") validateRegister(e, byId);
  else if (p.kind === "lead") validateLead(e, byId);
  else await validateEvaluation(e, byId);
}

// Replay quality actions against the exact engagement revisions. Existing
// authors can differ from uploaders on older imported files. Check both.
async function checkQualityAction(e, user) {
  const byId = new Map(),
    actors = new Set();
  let cursor = 0;
  for (;;) {
    let count = 0;
    for await (const row of changes.iterate(e.eng, cursor)) {
      const v = JSON.parse(decrypt(row.event, e.eng + row.id + row.actor));
      if (v.payload.kind === "ledger") v.payload.data = "";
      if (v.payload.kind === "doc") v.payload.value.data = "";
      if (v.payload.kind !== "quality") {
        actors.add(identity(v.by));
        actors.add(identity(row.actor));
      }
      byId.set(v.id, v);
      cursor = row.seq;
      count++;
    }
    if (count < 256) break;
  }
  const q = e.payload.record;
  if (
    q.stage === "Review" &&
    q.outcome !== "Withdrawn" &&
    actors.has(identity(user.name))
  )
    return false;
  if (q.stage === "Plan" && q.required && actors.has(identity(q.reviewer)))
    return false;
  if (q.stage === "Clearance") {
    const plan = byId.get(q.plan)?.payload.record;
    if (plan?.required && actors.has(identity(plan.reviewer))) return false;
  }
  checkQuality(e, byId);
  if (
    hardened &&
    (q.stage === "Clearance" || (q.stage === "Plan" && !q.required))
  ) {
    const a = readiness([...byId.values(), e]);
    if (a.quality.listed && !a.quality.plan?.required) return false;
    if (q.stage === "Clearance" && a.quality.status !== "Cleared") return false;
  }
  return true;
}

// Filing commands run inside the engagement's serialised transaction. Never
// trust the caller's snapshot or report date without replaying the stored work.
async function historyFor(eng, cursor = 0) {
  const history = [];
  for (;;) {
    let count = 0;
    for await (const row of changes.iterate(eng, cursor)) {
      const v = JSON.parse(decrypt(row.event, eng + row.id + row.actor));
      if (v.payload.kind === "ledger") v.payload.data = "";
      if (v.payload.kind === "doc") v.payload.value.data = "";
      history.push(v);
      cursor = row.seq;
      count++;
    }
    if (count < 256) break;
  }
  return history;
}
// Called under the same engagement lock and transaction as the request update.
// Only extraction fields come from the workstation. The original upload supplies
// the bytes and the server supplies the actor, time, origin and file manifest.
async function intake(eng, receipt, files, documents) {
  const history = await historyFor(eng);
  if (
    history.some(
      (e) =>
        e.payload.kind === "doc" &&
        receipt.files.some((f) => f.hash === e.payload.value.hash),
    )
  )
    return true;
  const batch = documents.map(({ value, info }, i) => {
    const {
      supplier,
      invoice,
      date,
      cents,
      currency,
      abn,
      gst,
      hash,
      name,
      engine,
      region,
    } = value;
    if (hash !== receipt.files[i].hash || name !== files[i].name)
      throw Error("Upload changed");
    const e = event(
      eng,
      {
        kind: "doc",
        value: {
          supplier,
          invoice,
          date,
          cents,
          currency,
          abn,
          gst,
          hash,
          name,
          engine,
          region,
          data: files[i].data,
          request: receipt.request,
        },
      },
      undefined,
      [],
      receipt.receivedBy,
    );
    e.extensions = { [receiptKey]: receipt, [extractionKey]: info };
    checkReceipt(e);
    const parsed = extraction(e);
    if (!parsed) throw Error("Invalid extraction");
    e.extensions[extractionKey] = parsed;
    return eventSchema.parse(e);
  });
  for (const e of batch)
    await put.run(
      eng,
      e.id,
      e.by,
      encrypt(JSON.stringify(e), eng + e.id + e.by),
    );
  return false;
}
// Client PostgreSQL sessions deliberately cannot see the filing event.
async function lockRequests(eng) {
  const open = await db
    .prepare(
      "SELECT id,recipient,detail FROM requests WHERE eng=? ORDER BY rowid DESC",
    )
    .all(eng);
  for (const { id, detail } of open) {
    const context = eng + id,
      value = JSON.parse(decrypt(detail, context));
    if (value.status !== "Received" && !value.locked)
      await db
        .prepare("UPDATE requests SET detail=? WHERE id=?")
        .run(encrypt(JSON.stringify({ ...value, locked: true }), context), id);
  }
}
async function validateFilingCommand(e) {
  const history = await historyFor(e.eng);
  await verifyFiling([...history, e]);
  if (
    hardened &&
    e.payload.record.stage === "Report" &&
    standards(history).attention
  )
    throw Error("Resolve outstanding documentation checks before filing.");
}
async function dispatch(url, user, body, inspect) {
  const reply = (status, data = {}) => ({ status, data });
  if (await devices.blocked(user))
    return reply(403, { denied: true, credential: true });
  if (url === "/api/component") return components.act(user, body, reply);
  if (!(await components.permitted(body.eng)))
    return reply(403, { denied: true });
  const component = settings.components.get(body.eng);
  if (component && url === "/api/requests") return reply(403);
  if (url === "/api/reservations")
    return devices.reserve(
      user,
      body,
      reply,
      get,
      await get(filingId(body.eng), body.eng),
    );
  if (url === "/api/requests") {
    if (
      !["list", "download"].includes(body.action) &&
      user.role !== "client" &&
      (await get(filingId(body.eng), body.eng))
    )
      return reply(409, { frozen: true });
    return portal(user, body, reply);
  }
  // Check before staging any file or inserting events. An old snapshot may
  // have advanced again and reused the same sequence for a different event.
  let last = null;
  if (
    body.cursor !== undefined &&
    (!Number.isSafeInteger(body.cursor) || body.cursor < 0)
  )
    return reply(400);
  if (body.cursor) {
    const saved = await checkpoint.get(body.eng, body.cursor);
    if (!saved) return reply(409, { historyMismatch: true });
    last = saved.id;
  }
  if (body.last !== undefined && body.last !== last)
    return reply(409, { historyMismatch: true });
  if (url === "/api/transfer") return files.handle(user, body, reply);
  const { eng, cursor, events } = body;

  if (
    !Number.isSafeInteger(cursor) ||
    cursor < 0 ||
    !Array.isArray(events) ||
    events.length > 256
  )
    return reply(400);
  let checkProgramme = false;
  const barrier = events.length && (await get(filingId(eng), eng));
  const pending = [],
    buckets = [],
    drafts = [];
  for (const raw of events) {
    const e = eventSchema.parse(raw),
      p = e.payload;
    if (e.eng !== eng) return reply(400);
    if (assessed(e)) {
      if (body.disclosureReturns !== true) return reply(426, { upgrade: true });
      if (e.by !== user.name) return reply(403, { authorMismatch: true });
    }
    if (specialistEvent(e)) {
      if (body.specialistReviews !== true) return reply(426, { upgrade: true });
      if (e.by !== user.name) return reply(403, { authorMismatch: true });
    }
    if (wordEvent(e)) {
      if (body.wordReturns !== true) return reply(426, { upgrade: true });
      if (e.by !== user.name) return reply(403, { authorMismatch: true });
    }
    if (comparativeEvent(e)) {
      if (body.comparativeReviews !== true)
        return reply(426, { upgrade: true });
      if (e.by !== user.name) return reply(403, { authorMismatch: true });
    }
    if (e.extensions?.[digitalKey] !== undefined) {
      if (body.digitalReviews !== true) return reply(426, { upgrade: true });
      if (e.by !== user.name) return reply(403, { authorMismatch: true });
    }
    if (reservedOrigin(e) || (component && p.kind === "eng")) return reply(403);
    if (
      e.extensions?.[programmeKey]?.basis?.edition?.period &&
      body.methodologyPeriods !== true
    )
      return reply(426, { upgrade: true });
    if (
      e.extensions?.[programmeKey]?.basis?.edition &&
      body.methodologies !== true
    )
      return reply(426, { upgrade: true });
    if (e.extensions?.[programmeKey] !== undefined && body.programmes !== true)
      return reply(426, { upgrade: true });
    if (p.kind === "risk" || p.kind === "eng") checkProgramme = true;
    if (
      (hardened || component || e.extensions?.[programmeKey] !== undefined) &&
      e.by !== user.name
    )
      return reply(403, { authorMismatch: true });
    if (e.parents.length && !versioned(p.kind)) return reply(400);
    if (body.chunked) {
      const bucket = await files.hydrate(e, user);
      if (bucket) {
        if (events.length !== 1) return reply(400);
        buckets.push(bucket);
      }
    }
    const existing = await get(e.id, eng);
    if (existing) {
      if (existing.event !== JSON.stringify(e)) return reply(409);
      continue;
    }
    if (
      p.kind === "paper" &&
      e.parents.length > 1 &&
      !e.extensions?.[resolutionKey]
    )
      return reply(400, { resolutionRequired: true });
    // A generic paper edit may not detach a protected comparison. Parent
    // revisions in this same batch are checked by validateWorkbenchLinks.
    if (p.kind === "paper") {
      for (const parent of e.parents) {
        const prior = await get(parent, eng);
        if (prior) {
          const previous = JSON.parse(prior.event);
          if (assessed(previous) && !assessed(e))
            return reply(400, { disclosureRequired: true });
          if (specialistEvent(previous) && !specialistEvent(e))
            return reply(400, { specialistRequired: true });
          if (wordEvent(previous) && !wordEvent(e))
            return reply(400, { wordRequired: true });
          const links = previous.extensions;
          for (const key of [digitalKey, comparativeKey])
            if (links?.[key] !== undefined && e.extensions?.[key] === undefined)
              return reply(
                400,
                key === digitalKey
                  ? { digitalRequired: true }
                  : { comparativeRequired: true },
              );
        }
      }
    }
    // A firm-managed origin may only be created by the rollover transaction.
    if (
      e.extensions?.[authorityKey] !== undefined ||
      e.extensions?.[receiptKey] !== undefined
    )
      return reply(403);
    if (p.kind === "eng") {
      const first = await firstChange.get(eng);
      if (
        first &&
        JSON.parse((await get(first.id, eng)).event).extensions?.[authorityKey]
      )
        return reply(409, { occupied: true });
    }
    if (user.role !== "manager" && versioned(p.kind)) {
      if (permanent(e)) return reply(403, { permanent: true });
      // A client cannot remove protection by omitting the folder or parent.
      for (const row of await revisions.all(eng, e.target)) {
        const old = await get(row.id, eng);
        if (old && permanent(JSON.parse(old.event)))
          return reply(403, { permanent: true });
      }
    }
    if (p.kind === "filing") {
      if (events.length !== 1) return reply(400);
      if (e.by !== user.name || !permitted(user.role, p.record.stage))
        return reply(403);
      if (
        p.record.stage === "Report" &&
        (await components.recheck(eng, inspect))?.reopened
      )
        return reply(409, { stale: true, componentChanged: true });
      try {
        await validateFilingCommand(e);
      } catch {
        return reply(409, { stale: true });
      }
    } else if (barrier) return reply(409, { frozen: true });
    else if (e.id === filingId(eng)) return reply(400);
    else if (p.kind === "quality") {
      if (
        e.by !== user.name ||
        !canRecordQuality(user.role, p.record) ||
        !(await checkQualityAction(e, user))
      )
        return reply(403);
    } else if (
      user.role !== "manager" &&
      !(
        (user.role === "preparer" && p.kind !== "review") ||
        (user.role === "reviewer" && ["review", "note"].includes(p.kind))
      )
    )
      return reply(403);
    if (p.kind === "paper" && p.response) {
      const assessment = await get(p.response.revision, eng);
      const risk = assessment && JSON.parse(assessment.event);
      if (!risk || !matchesRisk(p, risk)) return reply(400);
      if (risk.extensions?.[programmeKey] !== undefined) checkProgramme = true;
    }
    if (
      [
        "evaluation",
        "lead",
        "register",
        "confirmation",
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
      ].includes(p.kind)
    )
      await checkReferences(e);
    if (p.kind === "balance") {
      const saved = await get(e.target, eng);
      const ledger = saved && JSON.parse(saved.event).payload;
      if (ledger?.kind !== "ledger" || !matchesLedger(p, ledger))
        return reply(400);
    }
    if (p.kind === "review") {
      const record = await get(p.revision, eng);
      if (!record || record.actor === user.name) return reply(403);
      const decision = JSON.parse(record.event);
      if (
        specialistEvent(decision) &&
        (e.by !== user.name ||
          reviewIssue(e, decision) ||
          !specialistMatches(e, decision))
      )
        return reply(403, { invalidReview: true });
      if (
        assessed(decision) &&
        (e.by !== user.name ||
          reviewIssue(e, decision) ||
          disclosureAuthor(decision, e.by))
      )
        return reply(403, { invalidReview: true });
      if (
        wordEvent(decision) &&
        (e.by !== user.name ||
          reviewIssue(e, decision) ||
          identity(returnRecord(decision).checkedBy) === identity(e.by))
      )
        return reply(403, { invalidReview: true });
      if (
        decision.extensions?.[comparativeKey] !== undefined &&
        (e.by !== user.name ||
          reviewIssue(e, decision) ||
          !replayMatches(e, decision))
      )
        return reply(403, { invalidReview: true });
      if (
        decision.extensions?.[digitalKey] !== undefined &&
        (e.by !== user.name ||
          reviewIssue(e, decision) ||
          identity(digitalRecord(decision).checkedBy) === identity(e.by))
      )
        return reply(403, { invalidReview: true });
      if (decision.extensions?.[programmeKey] !== undefined) {
        if (e.by !== user.name) return reply(403, { authorMismatch: true });
        checkProgramme = true;
      }
      if ((hardened || component) && reviewIssue(e, decision))
        return reply(403, { invalidReview: true });
      if (
        ((decision.payload.kind === "group" ||
          decision.payload.kind === "related" ||
          decision.payload.kind === "representations" ||
          decision.payload.kind === "laws" ||
          decision.payload.kind === "claims" ||
          decision.payload.kind === "governance" ||
          decision.payload.kind === "services" ||
          decision.payload.kind === "procedures") &&
          (!identity(e.by) || identity(e.by) === identity(decision.by))) ||
        decision.target !== e.target ||
        (([
          "balance",
          "evaluation",
          "lead",
          "register",
          "confirmation",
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
          "risk",
        ].includes(decision.payload.kind) ||
          decision.payload.response) &&
          (!p.text.trim() || e.by === decision.by)) ||
        ![
          "paper",
          "decision",
          "threshold",
          "balance",
          "evaluation",
          "risk",
          "lead",
          "register",
          "confirmation",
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
        ].includes(decision.payload.kind) ||
        decision.payload.ready === false
      )
        return reply(403);
    }
    if (
      (p.kind === "doc" || p.kind === "ledger") &&
      createHash("sha256")
        .update(Buffer.from((p.kind === "doc" ? p.value : p).data, "base64"))
        .digest("hex") !== (p.kind === "doc" ? p.value : p).hash
    )
      return reply(400);
    if (["paper", "plan"].includes(p.kind)) drafts.push(e);
    pending.push([
      eng,
      e.id,
      user.name,
      encrypt(JSON.stringify(e), eng + e.id + user.name),
    ]);
  }
  if (pending.length) {
    if (
      checkProgramme ||
      events.some(hasSettlement) ||
      events.some(hasWorkbenchLinks)
    ) {
      const staged = pending.map(([, id, actor, data]) =>
        JSON.parse(decrypt(data, eng + id + actor)),
      );
      try {
        const history = [...(await historyFor(eng)), ...staged];
        validateSettlements(history, staged);
        validateWorkbenchLinks(history, staged);
        if (staged.some((e) => e.extensions?.[digitalKey] !== undefined))
          await checkDigitalTaxonomies(
            staged,
            new Map(history.map((e) => [e.id, e])),
          );
      } catch {
        return reply(400);
      }
    }
    if (events.some((e) => e.payload.kind === "filing"))
      await lockRequests(eng);
    for (const row of pending) await put.run(...row);
    if (drafts.length) await merge(eng, drafts);
  }
  const checked = await components.recheck(eng, inspect);
  for (const bucket of buckets) await files.discard(bucket);
  const blobs = {},
    out = [],
    actors = {};
  let next = cursor,
    n = 0;
  for await (const row of changes.iterate(eng, cursor)) {
    const change = JSON.parse(decrypt(row.event, eng + row.id + row.actor));
    const p = change.payload;
    if (
      (body.disclosureReturns !== true && assessed(change)) ||
      (body.specialistReviews !== true && specialistEvent(change)) ||
      (body.wordReturns !== true && wordEvent(change)) ||
      (body.comparativeReviews !== true && comparativeEvent(change)) ||
      (body.digitalReviews !== true &&
        change.extensions?.[digitalKey] !== undefined) ||
      (body.methodologyPeriods !== true &&
        change.extensions?.[programmeKey]?.basis?.edition?.period) ||
      (body.methodologies !== true &&
        change.extensions?.[programmeKey]?.basis?.edition) ||
      (body.programmes !== true &&
        change.extensions?.[programmeKey] !== undefined) ||
      (body.contracts !== true &&
        ((p.kind === "doc" && p.value.contractPages) ||
          (["claims", "laws"].includes(p.kind) && p.contracts)))
    )
      return reply(426, { upgrade: true });
    if (body.chunked) files.split(change, blobs);
    out.push(change);
    actors[row.id] = row.actor;
    next = row.seq;
    last = row.id;
    n += row.event.length;
    if (n > 2000000) break;
  }
  return reply(200, {
    events: out,
    blobs,
    grant: {
      ...(component ? { component: component.code } : {}),
      ...(checked?.checkedGroup ? { checkedGroup: checked.checkedGroup } : {}),
      role: user.role,
      device: user.device,
      name: user.name,
      seconds: Math.floor(offlineHours * 3600),
    },
    actors,
    cursor: next,
    last,
    more: out.length === 256 || n > 2000000,
  });
}
