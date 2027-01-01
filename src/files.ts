import {
  specialistRecord,
  replayKey as specialistReplay,
} from "./specialist-review";
import { inspectSchedule, specialistKey } from "./specialist-tests";
import { comparativeKey, comparativeRecord } from "./comparative-review";
import { statementRows } from "./group-statements";
import { groupKey, groupPreparation, reviewGroup } from "./organisation";
import { disclosureKey, disclosure, questions } from "./disclosures";
import {
  digitalKey,
  digitalRecord,
  previousDifferences,
} from "./digital-review";
import { returnedKey, returnRecord } from "./returned";
import { decisions, programmeInfo, scenarios } from "./programme";
import { addExchange } from "./exchange";
import { details } from "./extraction";
import { allocationKey, bankKey, portions, usage } from "./settlement";
import { compareItem, lineIndex, needsSection } from "./other-information";
import {
  serviceFields,
  analysisFields,
  coverageGap,
  variance,
} from "./procedures";
import { governanceFields, significant, finished } from "./governance";
import { claimFields, totalProvision, cents, limited } from "./claims";
import { lawFields, matterFields, matterIssue } from "./laws";
import { disclaimer, outstanding } from "./representations";
import { procedures, listingEvents, exposure, testAmount } from "./related";
import { consolidate, linkedReturn, recheckCodes } from "./group";
import { filingState, verifyFiling } from "./filing";
import {
  reportSections,
  reportSources,
  mappedFigures,
  forecastGap,
  statements,
} from "./reporting";
import { forecast, timing, horizonWarning } from "./closing";
import { exposureOf } from "./misstatements";
import { summarise } from "./leads";
import { project, hits } from "./sampling";
import { compare } from "./balance";
import { readiness, levels, materialityBand } from "./audit";
import type Excel from "exceljs";
import Papa from "papaparse";
import JSZip from "jszip";
import { insertMarker } from "./drill";
import { current, event, date, amount, decimal, type Event } from "./core";
import { bytes } from "./bytes";
import { render } from "./pdf";
export async function download(name: string, data: Uint8Array) {
  const raw = new Uint8Array(data);
  if ("__TAURI_INTERNALS__" in window) {
    const path = await (
      await import("@tauri-apps/plugin-dialog")
    ).save({ defaultPath: name });
    if (path)
      await (await import("@tauri-apps/plugin-fs")).writeFile(path, raw);
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([raw]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function sheet(file: File) {
  if (file.size > 10000000) throw Error("Maximum listing size 10 MB");
  if (file.name.toLowerCase().endsWith(".csv")) {
    const result = Papa.parse<string[]>(await file.text(), {
      skipEmptyLines: true,
    });
    if (result.errors.length) throw Error(result.errors[0].message);
    return result.data;
  }
  const book = new (await import("exceljs")).default.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const rows: string[][] = [];
  book.worksheets[0].eachRow({ includeEmpty: true }, (row) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, i) => {
      cells[i - 1] =
        cell.value instanceof Date
          ? cell.value.toISOString().slice(0, 10)
          : cell.formula
            ? "[formula]"
            : cell.text;
    });
    rows.push(cells);
  });
  return rows;
}
export const columns = [
  "Supplier",
  "Invoice",
  "Amount",
  "Date",
  "Description",
  "Currency",
];
export function listing(
  eng: string,
  source: string,
  rows: string[][],
  map: number[],
) {
  const rejected: string[] = [],
    events: Event[] = [];
  let total = 0n;
  rows.slice(1).forEach((row, i) => {
    const [supplier, invoice, value, day, description, code] = map.map(
      (index) => row[index]?.trim() || "",
    );
    const currency = code.toUpperCase() || "AUD";
    try {
      if (!supplier || !date(day) || !/^[A-Z]{3}$/.test(currency))
        throw Error("Check supplier, date and currency");
      const cents = amount(value);
      if (currency !== "AUD") throw Error("Only AUD listings supported");
      events.push(
        event(eng, {
          kind: "row",
          value: {
            source,
            line: i + 2,
            supplier,
            invoice,
            description,
            date: date(day),
            currency,
            cents,
          },
        }),
      );
      total += BigInt(cents);
    } catch (e) {
      rejected.push("Row " + (i + 2) + " • " + String(e));
    }
  });
  events.push(
    event(eng, {
      kind: "batch",
      source,
      count: events.length,
      total: String(total),
      rejected,
    }),
  );
  return events;
}
export { snapshot, restore } from "./archive";
import { checkRecord } from "./verification";
export async function workbook(events: Event[], exercise = false) {
  const { docs, rows, state } = current(events),
    book = new (await import("exceljs")).default.Workbook(),
    zip = new JSZip();
  function tab(name: string, labels: string[]) {
    const t = book.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    t.columns = labels.map((header) => ({
      header,
      width: Math.max(header.length + 5, 24),
    }));
    t.getRow(1).eachCell((c) => {
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF16334B" },
      };
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    });
    return t;
  }
  const overview = tab("Summary", ["Field", "Value"]),
    testing = tab("Testing", [
      "ID",
      "Supplier",
      "Invoice",
      "Date",
      "AUD",
      "Status",
      "Reason",
      "Source",
      "Line",
      "Source links",
    ]),
    evidence = tab("Evidence", [
      "Row",
      "Document",
      "PDF",
      "Page",
      "Region",
      "Excerpt",
      "Fingerprint",
    ]),
    exceptions = tab("Exceptions", ["ID", "Supplier", "Status", "Details"]),
    reviews = tab("Review history", [
      "Target",
      "Who",
      "When",
      "Action",
      "Details",
      "Revision",
      "Thread action",
    ]),
    imports = tab("Reconciliation", ["Source", "Rows", "AUD", "Rejected"]);
  const audit = readiness(events);
  const excel = (v: bigint | null) =>
    v === null
      ? null
      : v > 999999999999999n || v < -999999999999999n
        ? decimal(v)
        : Number(v) / 100;
  const filing = filingState(events);
  if (filing.first) {
    const fingerprint = await verifyFiling(events);
    overview.addRow(["File status", filing.status]);
    overview.addRow(["Report date", filing.first.payload.date]);
    overview.addRow(["Assembly target", filing.due]);
    overview.addRow([
      "Assembly completed",
      filing.lock?.payload.date ?? "Pending",
    ]);
    overview.addRow(["Retain through", filing.until]);
    overview.addRow(["Retention hold", filing.hold ? "Active" : "None"]);
    overview.addRow([
      "Addendum",
      filing.pending
        ? "Awaiting review"
        : filing.returned
          ? "Changes required"
          : "No outstanding review",
    ]);
    overview.addRow(["File SHA-256", fingerprint]);
    const log = tab("File assembly", [
      "Revision",
      "Action",
      "Action date",
      "By",
      "Recorded",
      "Previous",
      "Prior SHA-256",
    ]);
    const details = tab("Filing details", ["Revision", "Field", "Value"]);
    for (const e of filing.chain) {
      const p = e.payload;
      log.addRow([
        e.id,
        p.record.stage,
        p.date,
        e.by,
        e.at,
        p.previous,
        p.digest,
      ]);
      for (const [k, v] of Object.entries(p.record)) {
        if (k === "stage" || v === null) continue;
        if (k === "exceptional") {
          for (const [field, value] of Object.entries(v))
            details.addRow([e.id, field, value]);
        } else details.addRow([e.id, k, v]);
      }
    }
  }
  const q = audit.quality;
  overview.addRow(["Engagement quality", q.status]);
  if (q.history.length) {
    const log = tab("Quality review", [
      "Revision",
      "Stage",
      "Actor",
      "Procedure date",
      "Recorded",
      "Outcome",
      "Plan revision",
      "Report revision",
      "Current head",
      "Work revisions",
    ]);
    const details = tab("Quality assessments", [
      "Revision",
      "Field",
      "Finding",
    ]);
    const judgements = tab("Significant judgements", [
      "Review revision",
      "Reviewer",
      "Procedure date",
      "Source revision",
      "Type",
      "Evaluation",
    ]);
    const byId = new Map(events.map((v) => [v.id, v]));
    overview.addRow(["Partner", q.planEvent?.by]);
    overview.addRow(["Independent reviewer", q.plan?.reviewer]);
    overview.addRow([
      "Draft download",
      q.blocked ? "Held" : "Training copy only",
    ]);
    for (const e of q.history) {
      if (e.payload.kind !== "quality") continue;
      const r = e.payload.record;
      log.addRow([
        e.id,
        r.stage,
        e.by,
        r.date,
        e.at,
        r.stage === "Plan"
          ? r.required
            ? "Review required"
            : "Not required"
          : r.stage === "Review"
            ? r.outcome
            : r.stage,
        r.stage === "Plan" ? e.id : r.plan,
        "report" in r ? r.report : null,
        q.group.includes(e),
        "basis" in r ? r.basis.length : null,
      ]);
      for (const parent of e.parents)
        details.addRow([e.id, "Prior revision", parent]);
      for (const [key, value] of Object.entries(r)) {
        if (value !== null && value !== "" && !Array.isArray(value))
          details.addRow([e.id, key, value]);
      }
      if (r.stage === "Review")
        for (const j of r.judgements)
          judgements.addRow([
            e.id,
            e.by,
            r.date,
            j.source,
            byId.get(j.source)?.payload.kind,
            j.assessment,
          ]);
      if (details.rowCount > 1048576 || judgements.rowCount > 1048576)
        throw Error("Too many quality review rows for Excel.");
    }
  }
  if (audit.services.versions.length || audit.procedures.versions.length) {
    const byId = new Map(events.map((e) => [e.id, e]));
    const summary = tab("Procedure reviews", [
      "Revision",
      "Status",
      "Standard",
      "Preparer",
      "Period start",
      "Period end",
      "Proposed report",
      "Workpaper revision",
      "Conclusion",
      "Resolution",
    ]);
    for (const k of ["services", "procedures"] as const) {
      const a = audit[k];
      if (!a.versions.length) continue;
      overview.addRow([
        k === "services" ? "Service organisations" : "Analytical procedures",
        a.status,
      ]);
      const sheet =
        k === "services"
          ? tab("Service organisations", [
              "Revision",
              "Item",
              "Report type",
              "From",
              "Through or as at",
              "Issued",
              "Coverage gap",
              "Basis for reliance",
              "Evidence",
              "Retained PDF",
              "Document revision",
              "SHA-256",
              ...Object.values(serviceFields),
            ])
          : tab("Analytical procedures", [
              "Revision",
              "Item",
              "Purpose",
              "Performed",
              "Expected AUD",
              "Actual AUD",
              "Acceptable difference AUD",
              "Difference AUD",
              "Above threshold",
              "Inconsistent",
              "Investigation triggered",
              ...Object.values(analysisFields),
            ]);
      for (const e of a.versions) {
        const p = e.payload;
        if (p.kind !== "services" && p.kind !== "procedures") continue;
        summary.addRow([
          e.id,
          a.status,
          p.kind === "services" ? "ASA 402" : "ASA 520",
          e.by,
          p.kind === "services" ? p.periodStart : null,
          p.periodEnd,
          p.reportDate,
          p.paper,
          p.conclusion,
          p.resolution,
        ]);
        if (p.kind === "services") {
          for (const s of p.providers) {
            const doc = byId.get(s.doc ?? "");
            if (s.doc && doc?.payload.kind !== "doc")
              throw Error("Missing service assurance report.");
            sheet.addRow([
              e.id,
              s.id,
              s.reportType,
              s.start,
              s.end,
              s.issued,
              coverageGap(p, s),
              s.route,
              s.evidence,
              doc
                ? {
                    text: "Open PDF",
                    hyperlink: "evidence/" + doc.target + ".pdf",
                  }
                : null,
              s.doc,
              doc?.payload.kind === "doc" ? doc.payload.value.hash : null,
              ...(
                Object.keys(serviceFields) as (keyof typeof serviceFields)[]
              ).map((k) => s[k]),
            ]);
          }
        } else
          for (const c of p.comparisons) {
            const v = variance(c);
            sheet.addRow([
              e.id,
              c.id,
              c.purpose,
              c.performed,
              c.expected,
              c.actual,
              c.limit,
              v?.difference,
              v?.exceeded,
              c.inconsistent,
              v?.investigate,
              ...(
                Object.keys(analysisFields) as (keyof typeof analysisFields)[]
              ).map((k) => c[k]),
            ]);
          }
        if (sheet.rowCount > 1048576)
          throw Error("Too many procedure rows for Excel.");
      }
    }
  }
  if (audit.governance.versions.length) {
    const fields = Object.keys(
      governanceFields,
    ) as (keyof typeof governanceFields)[];
    const summary = tab("Governance", [
      "Revision",
      "Status",
      "Prepared by",
      "Period end",
      "Proposed report",
      "Listed",
      "Corporations Act",
      "Control opinion",
      "Written findings",
      "Two-way exchange",
      "Significant deficiencies",
      "Open actions",
      "Workpaper revision",
      ...Object.values(governanceFields),
    ]);
    const deficiencies = tab("Control deficiencies", [
      "Revision",
      "Deficiency ID",
      "Title",
      "Identified",
      "Description",
      "Potential effects",
      "Recommendation",
      "Rating",
      "Combination",
      "Basis",
      "Management route",
      "Exception",
      "Response",
      "Owner",
      "Due",
      "Status",
      "Closed",
      "Evidence",
    ]);
    const communications = tab("Communications", [
      "Revision",
      "Communication ID",
      "Audience",
      "Recipient",
      "Subject",
      "Form",
      "Planned",
      "Communicated",
      "Topics",
      "Deficiency IDs",
      "Message",
      "Delivery record",
      "File reference",
      "Retained copy",
      "Filename",
      "SHA-256",
    ]);
    overview.addRow(["Governance", audit.governance.status]);
    const byId = new Map(events.map((e) => [e.id, e]));
    for (const e of audit.governance.versions) {
      const p = e.payload;
      if (p.kind !== "governance") continue;
      summary.addRow([
        e.id,
        audit.governance.status,
        e.by,
        p.periodEnd,
        p.reportDate,
        p.listed,
        p.corporations,
        p.controlOpinion,
        p.writtenFindings,
        p.exchange,
        p.deficiencies.filter(significant).length,
        p.deficiencies.filter((d) => !finished(d)).length,
        p.paper,
        ...fields.map((k) => p[k]),
      ]);
      for (const d of p.deficiencies)
        deficiencies.addRow([
          e.id,
          d.id,
          d.title,
          d.found,
          d.description,
          d.effect,
          d.recommendation,
          d.rating,
          d.group,
          d.basis,
          d.management,
          d.exception,
          d.response,
          d.owner,
          d.due,
          d.stage,
          d.closed,
          d.verification,
        ]);
      for (const c of p.communications) {
        const doc = byId.get(c.doc ?? "");
        if (c.doc && doc?.payload.kind !== "doc")
          throw Error("Missing retained communication.");
        const pdf = doc?.payload.kind === "doc" ? doc.payload.value : undefined;
        communications.addRow([
          e.id,
          c.id,
          c.audience,
          c.recipient,
          c.subject,
          c.channel,
          c.due,
          c.sent,
          c.topics.join(", "),
          c.items.join(", "),
          c.body,
          c.record,
          c.copy,
          doc
            ? { text: "Open PDF", hyperlink: "evidence/" + doc.target + ".pdf" }
            : null,
          pdf?.name,
          pdf?.hash,
        ]);
      }
    }
  }
  if (audit.claims.versions.length) {
    const fields = Object.keys(claimFields) as (keyof typeof claimFields)[];
    const summary = tab("Litigation and claims", [
      "Revision",
      "Status",
      "Prepared by",
      "Period end",
      "Proposed report",
      "Recognised provisions AUD",
      "Other risks",
      "In-house primary",
      "Final enquiry",
      "Insufficient evidence",
      "Workpaper revision",
      "Letter revision",
      ...Object.values(claimFields),
    ]);
    const matters = tab("Claims", [
      "Revision",
      "Claim ID",
      "Title",
      "Source",
      "Risk",
      "Management evaluation",
      "Claimed AUD",
      "Treatment",
      "Provision AUD",
      "Audit assessment",
      "Disclosure",
    ]);
    const enquiries = tab("Legal enquiries", [
      "Revision",
      "Enquiry ID",
      "Counsel",
      "Route",
      "Address",
      "Selected claims",
      "Sent",
      "Due",
      "Outcome",
      "As at",
      "Received",
      "Response PDF",
      "File",
      "Page",
      "SHA-256",
      "Authorisation and dispatch",
      "Disagreement",
      "Discussion",
      "Findings",
      "Alternatives",
      "Evidence",
    ]);
    overview.addRow(["Litigation and claims", audit.claims.status]);
    const byId = new Map(events.map((e) => [e.id, e]));
    for (const e of audit.claims.versions) {
      const p = e.payload;
      if (p.kind !== "claims") continue;
      summary.addRow([
        e.id,
        audit.claims.status,
        e.by,
        p.periodEnd,
        p.reportDate,
        decimal(totalProvision(p)),
        p.otherRisk,
        p.inHouse,
        p.updateDate,
        limited(p),
        p.paper,
        p.letter,
        ...fields.map((k) => p[k]),
      ]);
      for (const m of p.matters)
        matters.addRow([
          e.id,
          m.id,
          m.title,
          m.source,
          m.risk,
          m.management,
          m.exposure ? decimal(cents(m.exposure)) : null,
          m.treatment,
          m.provision ? decimal(cents(m.provision)) : null,
          m.assessment,
          m.disclosure,
        ]);
      for (const r of p.requests) {
        const doc = byId.get(r.doc ?? "");
        if (r.doc && doc?.payload.kind !== "doc")
          throw Error("Missing counsel response.");
        const pdf = doc?.payload.kind === "doc" ? doc.payload.value : undefined;
        enquiries.addRow([
          e.id,
          r.id,
          r.counsel,
          r.route,
          r.address,
          r.items.join(", ") || "General",
          r.sent,
          r.due,
          r.outcome,
          r.asAt,
          r.received,
          doc
            ? { text: "Open PDF", hyperlink: "evidence/" + doc.target + ".pdf" }
            : null,
          pdf?.name,
          r.doc ? r.page : null,
          pdf?.hash,
          r.dispatch,
          r.disagreement,
          r.discussion,
          r.assessment,
          r.alternatives,
          r.result,
        ]);
      }
    }
  }
  if (audit.laws.versions.length) {
    const lawKeys = Object.keys(lawFields) as (keyof typeof lawFields)[];
    const matterKeys = Object.keys(
      matterFields,
    ) as (keyof typeof matterFields)[];
    const summary = tab("Laws and regulations", [
      "Revision",
      "Status",
      "Preparer",
      "Period end",
      "Proposed report",
      "Workpaper revision",
      "Letter revision",
      ...Object.values(lawFields),
    ]);
    const obligations = tab("Obligations", [
      "Revision",
      "Obligation ID",
      "Law or regulation",
      "Category",
      "Exposure",
      "Audit work and evidence",
    ]);
    const matters = tab("Investigations", [
      "Revision",
      "Matter",
      "Obligation ID",
      "Law or regulation",
      "Finding",
      "Effect",
      "Responsible auditor",
      "Discovered",
      "Follow-up due",
      "Intentional and material",
      "Governance",
      "Communicated",
      "Escalation",
      "External reporting",
      "Reported",
      "Incomplete assessment",
      ...Object.values(matterFields),
    ]);
    overview.addRow(["Laws and regulations", audit.laws.status]);
    for (const e of audit.laws.versions) {
      const p = e.payload;
      if (p.kind !== "laws") continue;
      summary.addRow([
        e.id,
        audit.laws.status,
        e.by,
        p.periodEnd,
        p.reportDate,
        p.paper,
        p.letter,
        ...lawKeys.map((k) => p[k]),
      ]);
      for (const o of p.obligations)
        obligations.addRow([
          e.id,
          o.id,
          o.law,
          o.category,
          o.exposure,
          o.testing,
        ]);
      p.matters.forEach((m, i) =>
        matters.addRow([
          e.id,
          i + 1,
          m.obligation,
          p.obligations.find((o) => o.id === m.obligation)?.law,
          m.stage,
          m.effect,
          m.owner,
          m.found,
          m.due,
          m.intentional,
          m.governance,
          m.communicated,
          m.escalation,
          m.external,
          m.reported,
          matterIssue(m, p.reportDate),
          ...matterKeys.map((k) => m[k]),
        ]),
      );
    }
  }
  if (audit.representations.versions.length) {
    const summary = tab("Representations", [
      "Revision",
      "Status",
      "Preparer",
      "At",
      "Period end",
      "Report date",
      "All periods",
      "Framework",
      "Auditor",
      "Management",
      "Authority",
      "Terms",
      "Other requirements",
      "Sent",
      "Due",
      "Dispatch",
      "Follow-up",
      "Unresolved",
      "Integrity",
      "Reliability",
      "Timing",
      "Implications",
      "Conclusion",
      "ASA 580 disclaimer",
      "Workpaper",
      "Conflict resolution",
    ]);
    const items = tab("Representation items", [
      "Revision",
      "Reference",
      "Wording",
      "Response",
      "Evidence event",
      "Page",
      "Assessment",
    ]);
    const evidence = tab("Representation evidence", [
      "Revision",
      "Evidence event",
      "Document",
      "Source",
      "SHA-256",
      "Form",
      "Dated",
      "Received",
      "Signers",
      "Basis",
    ]);
    const byId = new Map(events.map((v) => [v.id, v]));
    overview.addRow(["Written representations", audit.representations.status]);
    for (const e of audit.representations.versions) {
      const p = e.payload;
      if (p.kind !== "representations") continue;
      summary.addRow([
        e.id,
        audit.representations.status,
        e.by,
        e.at,
        p.periodEnd,
        p.reportDate,
        p.periods,
        p.framework,
        p.auditor,
        p.management,
        p.authority,
        p.terms,
        p.other,
        p.sent,
        p.due,
        p.dispatch,
        p.followUp,
        outstanding(p).length,
        p.integrity,
        p.reliability,
        p.timing,
        p.implications,
        p.conclusion,
        disclaimer(p) ? "Required" : "Assess separately",
        p.paper,
        p.resolution,
      ]);
      for (const c of p.clauses)
        items.addRow([
          e.id,
          c.reference,
          c.wording,
          c.status,
          c.doc,
          c.doc ? c.page : null,
          c.assessment,
        ]);
      for (const s of p.sources) {
        const doc = byId.get(s.doc);
        if (doc?.payload.kind !== "doc")
          throw Error("Missing written representation document.");
        evidence.addRow([
          e.id,
          s.doc,
          { text: "Open PDF", hyperlink: "evidence/" + doc.target + ".pdf" },
          doc.payload.value.name,
          doc.payload.value.hash,
          s.form,
          s.signed,
          s.received,
          s.signers,
          s.basis,
        ]);
      }
    }
  }
  if (audit.related.versions.length) {
    const assessment = tab("Related party review", [
      "Revision",
      "Status",
      "Prepared by",
      "Prepared at",
      "Population",
      "Net AUD",
      "Gross AUD",
      "Assessment workpaper",
      "Conflict resolution",
      ...Object.values(procedures),
    ]);
    const parties = tab("Related parties", [
      "Revision",
      "Party ID",
      "Party",
      "Connected through",
      "Parent ID",
      "Relationship",
      "Aliases",
      "Source",
      "Basis",
      "Non-disclosure response",
    ]);
    const transactions = tab("Related transactions", [
      "Revision",
      "Test ID",
      "Party ID",
      "Party",
      "Result",
      "Listing event",
      "Row target",
      "Supplier",
      "Reference",
      "Date",
      "Signed AUD",
      "Source",
      "Line",
      "Evidence and conclusion",
      "Workpaper",
      "Significant risk",
      "Contract and rationale",
      "Approval",
      "Arm’s length asserted",
      "Support",
      "Omitted",
      "Response",
    ]);
    const listing = new Map(listingEvents(events).map((v) => [v.id, v]));
    overview.addRow(["Related parties", audit.related.status]);
    for (const e of audit.related.versions) {
      const p = e.payload;
      if (p.kind !== "related") continue;
      const byId = new Map(p.parties.map((v) => [v.id, v]));
      const amounts = exposure(p, listing);
      assessment.addRow([
        e.id,
        audit.related.status,
        e.by,
        e.at,
        p.population.length,
        excel(amounts.net),
        excel(amounts.gross),
        p.paper,
        p.resolution,
        ...Object.keys(procedures).map((k) => p[k as keyof typeof procedures]),
      ]);
      for (const v of p.parties)
        parties.addRow([
          e.id,
          v.id,
          v.name,
          v.via ? byId.get(v.via)?.name : "Audited entity",
          v.via,
          v.nature,
          v.aliases.join("\n"),
          v.origin,
          v.basis,
          v.response,
        ]);
      for (const t of p.tests) {
        const source = t.row ? listing.get(t.row) : undefined,
          r = source?.payload.value;
        transactions.addRow([
          e.id,
          t.id,
          t.party,
          byId.get(t.party)?.name,
          t.result,
          t.row,
          source?.target,
          r?.supplier,
          r?.invoice ?? t.reference,
          r?.date ?? t.date,
          excel(testAmount(t, listing)),
          r?.source ?? "Outside listing",
          r?.line,
          t.finding,
          t.paper,
          t.risk,
          t.terms,
          t.approval,
          t.arm,
          t.support,
          t.omitted,
          t.response,
        ]);
      }
      if (transactions.rowCount > 1048576)
        throw Error(
          "Resolve conflicting registers before exporting more than Excel’s row limit.",
        );
    }
  }
  const preparations = events.filter(
    (e) => e.extensions?.[groupKey] !== undefined,
  );
  if (preparations.length) {
    const reserve = tab("Group translation", [
      "Revision",
      "Period end",
      "Source",
      "SHA-256",
      "Rate assumptions",
      "Component",
      "Currency",
      "Opening reserve AUD",
      "Activity AUD",
      "Rate effect AUD",
      "Rounding AUD",
      "Closing reserve AUD",
      "Independent trial",
      "Trial SHA-256",
      "Comparison accounts",
      "Counterparties",
    ]);
    const intercompany = tab("Intercompany balances", [
      "Revision",
      "Component",
      "Account",
      "Group account",
      "Counterparty",
      "Opening AUD",
      "Opening elimination",
      "Opening residual",
      "Closing AUD",
      "Closing elimination",
      "Closing residual",
      "Status",
    ]);
    let statements: Excel.Worksheet | undefined,
      checks: Excel.Worksheet | undefined,
      sources: Excel.Worksheet | undefined;
    for (const v of preparations) {
      const d = groupPreparation.parse(v.extensions![groupKey]),
        r = reviewGroup(d);
      if (
        intercompany.rowCount + r.matches.length > 1048576 ||
        reserve.rowCount + r.translation.length > 1048576
      )
        throw Error("Group preparation history exceeds the Excel row limit.");
      if (r.statements && d.version === 2) {
        statements ??= tab("Group statements", [
          "Revision",
          "Period end",
          "Statement",
          "Caption",
          "Code",
          "Column",
          "Prior AUD",
          "Current AUD",
        ]);
        checks ??= tab("Group statement checks", [
          "Revision",
          "Code",
          "Check",
          "Prior difference AUD",
          "Current difference AUD",
          "Caption map",
          "SHA-256",
          "Movements",
          "SHA-256",
        ]);
        sources ??= tab("Group statement sources", [
          "Revision",
          "Caption",
          "Section",
          "Entity",
          "Local account",
          "Group account",
          "Journal",
          "Basis",
          "Signed prior AUD",
          "Signed current AUD",
        ]);
        const rows = statementRows(r.statements);
        if (
          statements.rowCount + rows.length > 1048576 ||
          checks.rowCount + r.statements.checks.length > 1048576 ||
          sources.rowCount + r.statements.sources.length > 1048576
        )
          throw Error("Group statement history exceeds the Excel row limit.");
        for (const l of rows)
          statements.addRow([
            v.id,
            d.period,
            l.statement,
            l.label,
            l.code,
            l.entity,
            l.prior,
            l.current,
          ]);
        for (const l of r.statements.checks)
          checks.addRow([
            v.id,
            l.code,
            l.label,
            l.prior,
            l.current,
            d.captions.source,
            d.captions.digest,
            d.flows.source,
            d.flows.digest,
          ]);
        for (const l of r.statements.sources)
          sources.addRow([
            v.id,
            l.caption,
            l.section,
            l.entity,
            l.account,
            l.group,
            l.journal,
            l.basis,
            l.prior,
            l.current,
          ]);
      }
      for (const t of r.translation)
        reserve.addRow([
          v.id,
          d.period,
          d.source,
          d.digest,
          d.rates,
          t.entity,
          t.currency,
          t.opening,
          t.activity,
          t.exchange,
          t.rounding,
          t.closing,
          d.baseline?.source ?? "Not compared",
          d.baseline?.digest,
          r.comparison.length,
          r.declared ? "Declared" : "Inferred from journal",
        ]);
      for (const m of r.matches)
        intercompany.addRow([
          v.id,
          m.entity,
          m.account,
          m.group,
          m.counterparty,
          m.sourceOpening,
          m.eliminatedOpening,
          m.residualOpening,
          m.sourceClosing,
          m.eliminatedClosing,
          m.residualClosing,
          m.status,
        ]);
    }
  }
  if (audit.groupAudit.versions.length) {
    let returns: Excel.Worksheet | undefined;
    const historyById = new Map(events.map((e) => [e.id, e]));
    for (const e of events) {
      if (e.payload.kind !== "group") continue;
      const codes = recheckCodes(e);
      const source = codes.length ? historyById.get(e.parents[0]) : e;
      if (source?.payload.kind !== "group") continue;
      for (const c of source.payload.components) {
        const ref = linkedReturn(c);
        if (codes.length ? !codes.includes(c.code) : !ref) continue;
        returns ??= tab("Component returns", [
          "Group revision",
          "Recorded at",
          "Action",
          "Prior group revision",
          "Component",
          "Workspace",
          "Period",
          "Balance revision",
          "Review revision",
          "Trial SHA-256",
        ]);
        if (returns.rowCount >= 1048576)
          throw Error("Component return history exceeds the Excel row limit.");
        returns.addRow([
          e.id,
          e.at,
          codes.length ? "Reassessment required" : "Snapshot recorded",
          codes.length ? source.id : "",
          c.code,
          ref?.workspace,
          ref?.period,
          ref?.revision,
          ref?.review,
          c.data?.hash,
        ]);
      }
    }
    const summary = tab("Group audit", [
      "Revision",
      "Status",
      "Preparer",
      "At",
      "Materiality revision",
      "Balance revision",
      "Clearly trivial AUD",
      "Scope",
      "Risks",
      "Testing",
      "Communication",
      "Conclusion",
      "Reconciliation of revisions",
      "Adjustment file",
      "SHA-256",
    ]);
    const components = tab("Components", [
      "Revision",
      "Code",
      "Name",
      "Team",
      "Auditor",
      "Performance AUD",
      "Report above AUD",
      "Sent",
      "Acknowledged",
      "Due",
      "Received",
      "Competence and ethics",
      "Instructions",
      "Findings",
      "Review",
      "Workpaper revision",
      "Trial balance",
      "SHA-256",
    ]);
    const inputs = tab("Component balances", [
      "Revision",
      "Code",
      "Account",
      "Opening AUD",
      "Closing AUD",
    ]);
    const entries = tab("Consolidation journals", [
      "Revision",
      "Journal",
      "Component",
      "Account",
      "Opening AUD",
      "Closing AUD",
      "Reason",
    ]);
    const tie = tab("Consolidation", [
      "Revision",
      "Account",
      "Components open",
      "Adjustments open",
      "Group open",
      "Opening difference",
      "Components close",
      "Adjustments close",
      "Group close",
      "Closing difference",
      "Status",
    ]);
    overview.addRow(["Group audit", audit.groupAudit.status]);
    const value = (v: string | null) => (v === null ? null : excel(BigInt(v)));
    for (const e of audit.groupAudit.versions) {
      const p = e.payload;
      if (p.kind !== "group") continue;
      summary.addRow([
        e.id,
        audit.groupAudit.status,
        e.by,
        e.at,
        p.threshold,
        p.balance,
        value(p.trivial),
        p.scope,
        p.risks,
        p.testing,
        p.communication,
        p.conclusion,
        p.resolution,
        p.adjustments?.source,
        p.adjustments?.hash,
      ]);
      for (const c of p.components) {
        components.addRow([
          e.id,
          c.code,
          c.name,
          c.team,
          c.auditor,
          value(c.performance),
          value(c.reporting),
          c.sent,
          c.acknowledged,
          c.due,
          c.received,
          c.competence,
          c.instructions,
          c.findings,
          c.review,
          c.paper,
          c.data?.source,
          c.data?.hash,
        ]);
        for (const r of c.data?.trial ?? [])
          inputs.addRow([
            e.id,
            c.code,
            r.account,
            value(r.opening),
            value(r.closing),
          ]);
      }
      for (const r of p.adjustments?.lines ?? [])
        entries.addRow([
          e.id,
          r.journal,
          r.component,
          r.account,
          value(r.opening),
          value(r.closing),
          r.reason,
        ]);
      const source = events.find((v) => v.id === p.balance)?.payload;
      if (source?.kind === "balance") {
        const result = consolidate(p, source.trial);
        overview.addRow([
          "Consolidation exceptions · " + e.id,
          result.exceptions,
        ]);
        for (const r of result.rows)
          tie.addRow([
            e.id,
            r.account,
            excel(r.components.opening),
            excel(r.adjustments.opening),
            excel(r.expected.opening),
            excel(r.opening),
            excel(r.components.closing),
            excel(r.adjustments.closing),
            excel(r.expected.closing),
            excel(r.closing),
            r.status,
          ]);
      }
      if ([inputs, entries, tie, components].some((t) => t.rowCount > 1048576))
        throw Error(
          "Resolve group conflicts before exporting more than Excel’s row limit.",
        );
    }
  }
  if (audit.estimates.cases.length) {
    const estimates = tab("Estimates", [
      "Revision",
      "Name",
      "Status",
      "Measurement date",
      "Fair value level",
      "Approach",
      "Recorded AUD",
      "Low or point AUD",
      "High or point AUD",
      "Difference AUD",
      "Position",
      "Prior AUD",
      "Outcome AUD",
      "Prior less outcome AUD",
      "Repeated direction",
      "Bias assessment",
      "Conclusion",
      "Workpaper revision",
      "Preparer",
      "Prepared",
      "Reviewed by",
      "Reviewed",
      "Retirement reason",
    ]);
    const notes = tab("Estimate evidence", ["Revision", "Field", "Assessment"]);
    const flows = tab("Estimate cash flows", [
      "Revision",
      "Year",
      "Net cash flow AUD",
    ]);
    const scenarios = tab("Estimate sensitivity", [
      "Revision",
      "Scenario",
      "Discount rate %",
      "Present value AUD",
      "Change from base AUD",
    ]);
    for (const [t, columns] of [
      [estimates, [7, 8, 9, 10, 12, 13, 14]],
      [flows, [3]],
      [scenarios, [3, 4, 5]],
    ] as const)
      for (const i of columns) t.getColumn(i).numFmt = "#,##0.00";
    overview.addRow([
      "Accounting estimates (including retirements)",
      audit.estimates.cases.length,
    ]);
    overview.addRow([
      "Estimate review",
      audit.estimates.blocked ? "Outstanding" : "Reviewed",
    ]);
    const approvals = new Map(
      events.flatMap((e) =>
        e.payload.kind === "review" ? [[e.payload.revision, e] as const] : [],
      ),
    );
    const amount = (s: string | null) => excel(s === null ? null : BigInt(s));
    for (const c of audit.estimates.cases)
      for (const { e, p, status, result: r } of c.versions) {
        const approval = approvals.get(e.id);
        estimates.addRow([
          e.id,
          p.title,
          status,
          p.date,
          p.level,
          p.approach,
          ...(p.retirement
            ? Array(11).fill(null)
            : [
                excel(r.recorded),
                excel(r.low),
                excel(r.high),
                excel(r.delta),
                r.position,
                amount(p.prior),
                amount(p.outcome),
                excel(r.retrospective),
                r.retrospective === null || r.delta === null
                  ? null
                  : r.repeated,
                p.bias,
                p.conclusion,
              ]),
          p.paper,
          e.by,
          e.at,
          approval?.by,
          approval?.at,
          p.retirement,
        ]);
        if (p.retirement) continue;
        for (const [key, label] of Object.entries({
          method: "Management method",
          assumptions: "Assumptions",
          data: "Source data",
          risk: "Risk assessment",
          support: "Independent evidence",
          uncertainty: "Uncertainty",
          disclosures: "Disclosures",
          retrospective: "Retrospective review",
          biasReview: "Bias review",
          response: "Conclusion and treatment",
        }))
          notes.addRow([e.id, label, p[key as keyof typeof p]]);
        if (
          flows.rowCount + p.flows.length > 1048576 ||
          notes.rowCount > 1048576
        )
          throw Error("Too many estimate rows for Excel.");
        p.flows.forEach((v, i) => flows.addRow([e.id, i + 1, amount(v)]));
        r.scenarios.forEach((s, i) =>
          scenarios.addRow([
            e.id,
            ["Lower rate", "Base", "Higher rate"][i],
            s.rate / 100,
            excel(s.value),
            excel(s.value - r.scenarios[1].value),
          ]),
        );
      }
  }
  if (audit.reporting.group.length) {
    const summary = tab("Reporting", ["Revision", "Field", "Value"]);
    const table = tab("Financial statements", [
      "Revision",
      "Statement",
      "Caption",
      "Current AUD",
      "Prior AUD",
      "Total",
    ]);
    const map = tab("Statement mapping", [
      "Revision",
      "Lead caption",
      "Section",
      "Adjusted AUD",
      "Prior AUD",
      "Journal impact AUD",
    ]);
    const checks = tab("Disclosure checks", [
      "Revision",
      "Topic",
      "Finding",
      "Reference or explanation",
    ]);
    const annual = audit.reporting.group.some(
      (e) => e.payload.kind === "report" && e.payload.otherInformation,
    );
    const documents = annual
      ? tab("Other information", [
          "Report revision",
          "Document ID",
          "Title",
          "Received",
          "Owner",
          "Due",
          "Representation request",
          "File reference",
          "Final PDF",
          "SHA-256",
          "Reading and comparisons",
          "Audit knowledge",
          "Concerns",
          "Outcome",
          "Investigation",
          "Correction request",
          "Escalation",
          "Response",
          "Report wording",
        ])
      : undefined;
    const comparisons = annual
      ? tab("Annual comparisons", [
          "Report revision",
          "Document ID",
          "Comparison ID",
          "Page",
          "Item",
          "Statement",
          "Line",
          "Period",
          "Annual AUD",
          "Financial AUD",
          "Difference AUD",
          "Explanation",
        ])
      : undefined;
    const kam = audit.reporting.group.some(
      (e) => e.payload.kind === "report" && e.payload.kam,
    )
      ? tab("Key audit matters", [
          "Report revision",
          "Governance revision",
          "Matter ID",
          "Source communication ID",
          "Matter",
          "Auditor attention",
          "Decision",
          "Internal rationale",
          "Public status",
          "Omission basis",
          "Related disclosure",
          "No disclosure reason",
          "Why significant",
          "Audit response",
        ])
      : undefined;
    const draft = tab("Draft report", [
      "Revision",
      "Section",
      "Synthetic draft only · Unsigned · Do not issue",
    ]);
    const byId = new Map(events.map((e) => [e.id, e]));
    const root = events.find((e) => e.payload.kind === "eng")?.payload;
    overview.addRow(["Reporting", audit.reporting.status]);
    for (const e of audit.reporting.group) {
      const p = e.payload;
      if (p.kind !== "report") continue;
      const status = audit.reporting.status;
      const fields = [
        ["Status", status],
        ["Preparer", e.by],
        ["Prepared", e.at],
        ["Lead schedule revision", p.lead],
        ["Trial balance revision", p.balance],
        ["Register revision", p.register],
        ["Finalisation revision", p.closing],
        ["Framework", p.framework],
        ["Addressee", p.recipient],
        ["Period end", p.periodEnd],
        ["Proposed date", p.reportDate],
        ["Movement source", p.movementSource],
        ["Forecast difference explanation", p.cashExplanation],
        ["Matter", p.matter],
        ["Pervasive", p.pervasive],
        ["Proposed opinion", p.opinion],
        ["Rationale", p.rationale],
        ["Governance", p.governance],
        ["ASA 706 assessment", p.eligibility],
        ["Uncertainty disclosure", p.uncertainty],
        ["Uncertainty reference", p.uncertaintyNote],
      ];
      for (const v of events)
        if (v.payload.kind === "review" && v.payload.revision === e.id)
          fields.push(
            ["Reviewed by", v.by],
            ["Reviewed", v.at],
            ["Review scope", v.payload.text],
          );
      if (p.otherInformation) {
        const a = p.otherInformation;
        fields.push(
          ["ASA 720 listed", a.listed],
          ["Annual report arrangements", a.arrangements],
          ["Section required", needsSection(p)],
          ["Statutory requirement", a.mandated],
          ["Legal basis", a.legalBasis],
          ["Modification impact", a.modification],
          ["Limitation wording", a.limitation],
          ["Other information conclusion", a.conclusion],
        );
        const reference = reportSources(p, byId);
        const index = lineIndex(
          reference && !p.mapping.some((v) => v.section === "Unassigned")
            ? statements(p, mappedFigures(p, reference)).lines
            : [],
        );
        for (const d of a.documents) {
          const pdf = d.doc ? byId.get(d.doc) : undefined;
          if (d.doc && pdf?.payload.kind !== "doc")
            throw Error("Missing final annual report PDF.");
          documents?.addRow([
            e.id,
            d.id,
            d.title,
            d.received,
            d.owner,
            d.due,
            d.request,
            d.reference,
            pdf
              ? {
                  text: "Open PDF",
                  hyperlink: "evidence/" + pdf.target + ".pdf",
                }
              : null,
            pdf?.payload.kind === "doc" ? pdf.payload.value.hash : null,
            d.work,
            d.knowledge,
            d.concerns,
            d.outcome,
            d.investigation,
            d.correction,
            d.escalation,
            d.response,
            d.description,
          ]);
          for (const c of d.checks) {
            const line = index.get(c.line);
            const { actual, expected, difference } = compareItem(c, index);
            comparisons?.addRow([
              e.id,
              d.id,
              c.id,
              c.page,
              c.item,
              line?.statement,
              line?.label ?? c.line,
              c.period,
              excel(actual ?? null),
              excel(expected ?? null),
              excel(difference ?? null),
              c.explanation,
            ]);
          }
        }
      }
      if (p.kam) {
        const k = p.kam;
        fields.push(
          ["ASA 701 basis", k.mandate],
          ["Applicability", k.basis],
          ["Higher risks", k.risks],
          ["Significant judgements", k.judgements],
          ["Significant events", k.events],
          ["KAM determination", k.conclusion],
          ["Determination communication ID", k.notice],
          ["Communication record", k.record],
        );
        for (const c of k.candidates)
          kam?.addRow([
            e.id,
            p.governanceRevision,
            c.id,
            c.source,
            c.title,
            c.attention,
            c.outcome,
            c.reasoning,
            c.publicStatus,
            c.restriction,
            c.noDisclosure ? null : c.disclosure,
            c.noDisclosure ? c.disclosure : null,
            c.why,
            c.how,
          ]);
      }
      if (p.services)
        fields.push(["Service organisations revision", p.services]);
      if (p.procedures)
        fields.push(["Analytical procedures revision", p.procedures]);
      if (p.governanceRevision)
        fields.push(["Governance register revision", p.governanceRevision]);
      if (p.claims) fields.push(["Claims register revision", p.claims]);
      if (p.laws) fields.push(["Laws register revision", p.laws]);
      if (p.representations)
        fields.push(["Representation revision", p.representations]);
      if (p.related) fields.push(["Related party revision", p.related]);
      if (p.group) fields.push(["Group audit revision", p.group]);
      for (const id of p.estimates ?? [])
        fields.push(["Estimate revision", id]);
      for (const row of fields) summary.addRow([e.id, ...row]);
      for (const c of p.checks)
        checks.addRow([e.id, c.topic, c.finding, c.reference]);
      const src = reportSources(p, byId);
      if (!src || status === "Conflict" || status === "Reassess") continue;
      const figures = mappedFigures(p, src);
      if (map.rowCount + figures.length > 1048576)
        throw Error("Too many statement captions for Excel.");
      for (const f of figures)
        map.addRow([
          e.id,
          f.caption,
          f.section,
          excel(f.current),
          excel(f.prior),
          excel(f.change),
        ]);
      if (p.mapping.some((v) => v.section === "Unassigned")) continue;
      summary.addRow([
        e.id,
        "Forecast opening less closing cash AUD",
        excel(forecastGap(src, figures)),
      ]);
      const { lines, checks: ties } = statements(p, figures);
      for (const l of lines)
        table.addRow([
          e.id,
          l.statement,
          l.label,
          excel(l.current),
          excel(l.prior),
          l.total,
        ]);
      for (const t of ties)
        table.addRow([
          e.id,
          "Reconciliation differences",
          t.label,
          excel(t.current),
          excel(t.prior),
        ]);
      if (q.blocked) draft.addRow([e.id, "Held for quality review", q.status]);
      else if (p.ready && root?.kind === "eng") {
        draft.addRow([
          e.id,
          "Draft · " + status,
          root.name + " · " + p.reportDate,
        ]);
        draft.addRow([e.id, "To", p.recipient]);
        for (const [k, v] of reportSections(p, root.name)) {
          // Split large sections at paragraph boundaries to stay below Excel's cell limit.
          if (v.length <= 32767) draft.addRow([e.id, k, v]);
          else
            for (const paragraph of v.split("\n\n"))
              draft.addRow([e.id, k, paragraph]);
        }
      }
    }
    for (const t of [map, table])
      for (const col of t === map ? [4, 5, 6] : [4, 5])
        t.getColumn(col).numFmt = "#,##0.00";
    if (comparisons)
      for (const col of [9, 10, 11])
        comparisons.getColumn(col).numFmt = "#,##0.00";
    for (const t of [summary, checks, draft]) {
      t.getColumn(2).width = 38;
      t.getColumn(t.columnCount).width = 72;
      t.getColumn(t.columnCount).alignment = {
        wrapText: true,
        vertical: "top",
      };
    }
  }
  if (audit.closing.group.length) {
    const assessment = tab("Finalisation", ["Revision", "Field", "Value"]);
    const cash = tab("Cash forecast", [
      "Revision",
      "Month",
      "Receipts AUD",
      "Payments AUD",
      "Base close AUD",
      "Stress receipts AUD",
      "Stress payments AUD",
      "Stress close AUD",
    ]);
    const later = tab("Subsequent events", [
      "Revision",
      "Matter ID",
      "Occurred",
      "Discovered",
      "Timing",
      "Event and evidence",
      "Treatment",
      "Action and financial effect",
      "Post-report follow-up",
      "Resolved",
    ]);
    for (const e of audit.closing.group) {
      const p = e.payload;
      if (p.kind !== "closing") continue;
      const r = forecast(p);
      const rows = [
        ["Status", audit.closing.status],
        ["Prepared by", e.by],
        ["Prepared at", e.at],
        ["Period end", p.periodEnd],
        ["Approval", p.approval],
        ["Report", p.report],
        ["Issue", p.issue],
        ["Procedures through", p.through],
        ["Assessment horizon", p.horizon],
        ["Standard and period", p.basis],
        ["Assessment period warning", horizonWarning(p)],
        ["Opening cash AUD", excel(r.opening)],
        ["Receipts decline %", p.drop / 100],
        ["Payments increase %", p.rise / 100],
        ["Lowest base AUD", excel(r.low)],
        ["First base deficit", r.firstBase],
        ["Lowest stressed AUD", excel(r.stressedLow)],
        ["First stressed deficit", r.firstStress],
        ["Management assessment", p.management],
        ["Funding and plans", p.financing],
        ["Sensitivity evaluation", p.stressReview],
        ["Going concern", p.conclusion],
        ["Forecast workpaper revision", p.forecastPaper],
        ["Subsequent events procedures", p.procedures],
        ["Representations", p.representations],
        ["Events workpaper revision", p.eventsPaper],
        ["Matters", p.matters.length],
        ["Open matters", p.matters.filter((m) => !m.resolved).length],
        ["Events conclusion", p.eventConclusion],
        ["Reporting implications", p.implications],
      ];
      for (const v of events)
        if (v.payload.kind === "review" && v.payload.revision === e.id)
          rows.push(
            ["Reviewed by", v.by],
            ["Reviewed at", v.at],
            ["Review scope", v.payload.text],
          );
      for (const row of rows) assessment.addRow([e.id, ...row]);
      for (const f of r.rows)
        cash.addRow([
          e.id,
          f.month,
          ...[
            f.receipts,
            f.payments,
            f.base,
            f.reduced,
            f.increased,
            f.stress,
          ].map(excel),
        ]);
      for (const m of p.matters)
        later.addRow([
          e.id,
          m.id,
          m.occurred,
          m.known,
          timing(p, m),
          m.description,
          m.treatment,
          m.action,
          m.followUp,
          m.resolved,
        ]);
    }
    for (let i = 3; i <= 8; i++) cash.getColumn(i).numFmt = "#,##0.00";
    assessment.getColumn(2).width = 34;
    assessment.getColumn(3).width = 64;
    assessment.getColumn(3).alignment = { wrapText: true, vertical: "top" };
    overview.addRow(["Finalisation", audit.closing.status]);
  }
  if (audit.requests.length) {
    const letters = tab("Confirmations", [
      "Request",
      "Counterparty",
      "Side",
      "Type",
      "Balance date",
      "Book AUD",
      "Due",
      "Recipient address",
      "Auditor return address",
      "Selection and assertions",
      "Verification and control",
      "Negative rationale",
      "Direct response essential",
      "Outcome revision",
      "Status",
      "Dispatch date",
      "Dispatch reference",
      "Follow-up",
      "Outcome",
      "Response date",
      "Confirmed AUD",
      "Difference AUD",
      "Explained AUD",
      "Unexplained AUD",
      "Reliability",
      "Alternatives",
      "Conclusion",
      "Workpaper revision",
      "Preparer",
      "Reviewer",
      "Review date",
    ]);
    const bridges = tab("Confirmation differences", [
      "Request",
      "Revision",
      "Explanation",
      "Signed AUD",
    ]);
    const refs = tab("Confirmation evidence", [
      "Request",
      "Revision",
      "Role",
      "Filename",
      "PDF",
      "Page",
      "SHA-256",
      "Document event",
    ]);
    const byId = new Map(events.map((e) => [e.id, e]));
    const reviewsById = new Map(
      events.flatMap((e) =>
        e.payload.kind === "review" ? [[e.payload.revision, e] as const] : [],
      ),
    );
    for (const r of audit.requests) {
      const l = r.letter,
        id = r.request.id;
      for (const v of r.versions.length ? r.versions : [null]) {
        const p = v?.p,
          review = v && reviewsById.get(v.e.id);
        if (
          letters.rowCount >= 1048576 ||
          bridges.rowCount + (p?.reconciliation.length ?? 0) > 1048576 ||
          refs.rowCount + (p?.evidence.length ?? 0) > 1048576
        )
          throw Error("Confirmation records exceed Excel row limits.");
        letters.addRow([
          id,
          l.party,
          l.side,
          l.mode,
          l.asOf,
          excel(BigInt(l.book)),
          l.due,
          l.address,
          l.replyTo,
          l.selection,
          l.verification,
          l.negativeBasis,
          l.essential,
          v?.e.id,
          r.status,
          p?.sent,
          p?.dispatch,
          p?.followUp,
          p?.outcome,
          p?.received,
          p?.confirmed != null ? excel(BigInt(p.confirmed)) : null,
          excel(v?.delta ?? null),
          excel(v?.delta != null ? v.explained : null),
          excel(v?.residual ?? null),
          p?.reliability,
          p?.alternatives,
          p?.conclusion,
          p?.paper,
          v?.e.by ?? r.request.by,
          review?.by,
          review?.at,
        ]);
        if (!v) continue;
        for (const line of v.p.reconciliation)
          bridges.addRow([id, v.e.id, line.reason, excel(BigInt(line.amount))]);
        for (const ref of v.p.evidence) {
          const doc = byId.get(ref.revision);
          if (doc?.payload.kind !== "doc")
            throw Error(
              "Missing confirmation evidence. Complete sync before export.",
            );
          refs.addRow([
            id,
            v.e.id,
            ref.role,
            doc.payload.value.name,
            { text: "Open PDF", hyperlink: "evidence/" + doc.target + ".pdf" },
            ref.page,
            doc.payload.value.hash,
            doc.id,
          ]);
        }
      }
    }
    for (const i of [6, 21, 22, 23, 24])
      letters.getColumn(i).numFmt = "#,##0.00";
    bridges.getColumn(4).numFmt = "#,##0.00";
    overview.addRows([
      ["External confirmations", audit.requests.length],
      ["Open confirmations", audit.requests.filter((r) => !r.complete).length],
    ]);
  }
  const register = audit.misstatements;
  if (register.register.length) {
    const evaluation = tab("ASA 450 evaluation", [
      "Revision",
      "Status",
      "Materiality revision",
      "Overall AUD",
      "Performance AUD",
      "Outstanding net AUD",
      "Outstanding gross AUD",
      "Proposed gross AUD",
      "Corrected gross AUD",
      "Gross comparison",
      "Communication",
      "Qualitative and prior effects",
      "Conclusion",
      "Preparer",
      "Reviewer",
      "Review date",
    ]);
    const findings = tab("Misstatements", [
      "Register revision",
      "Item ID",
      "Description",
      "Nature",
      "Treatment",
      "Signed AUD",
      "Absolute comparison",
      "Basis and evidence",
      "Management response",
      "Posting",
      "Trial balance revision",
      "Workpaper revision",
      "Status",
    ]);
    const journal = tab("Adjustment journals", [
      "Register revision",
      "Item ID",
      "Trial balance revision",
      "Description",
      "Treatment",
      "Account",
      "Debit AUD",
      "Credit AUD",
      "Included in reviewed balances",
    ]);
    const trial = tab("Adjusted trial balance", [
      "Register revision",
      "Status",
      "Trial balance revision",
      "Source",
      "Account",
      "Original AUD",
      "Journal effect AUD",
      "Adjusted AUD",
      "Adjusted net AUD",
    ]);
    const captions = tab("Adjusted lead schedules", [
      "Register revision",
      "Status",
      "Trial balance revision",
      "Lead revision",
      "Caption",
      "Original AUD",
      "Journal effect AUD",
      "Adjusted AUD",
      "Prior AUD",
      "Movement AUD",
      "Investigate",
    ]);
    const lookup = new Map(events.map((e) => [e.id, e]));
    for (const e of register.register) {
      const p = e.payload;
      if (p.kind !== "register") continue;
      const threshold = lookup.get(p.threshold ?? "")?.payload;
      const limits =
        threshold?.kind === "threshold"
          ? levels(threshold.benchmark, threshold.rate, threshold.performance)
          : undefined;
      const compare = (v: bigint) =>
        materialityBand(v, lookup.get(p.threshold ?? ""));
      const totals = exposureOf(p),
        reviewer = events.find(
          (r) => r.payload.kind === "review" && r.payload.revision === e.id,
        );
      evaluation.addRow([
        e.id,
        register.status,
        p.threshold,
        limits && excel(BigInt(limits.overall)),
        limits && excel(BigInt(limits.performance)),
        excel(totals.net),
        excel(totals.gross),
        excel(totals.proposed),
        excel(totals.corrected),
        compare(totals.gross),
        p.communication,
        p.qualitative,
        p.conclusion,
        e.by,
        reviewer?.by,
        reviewer?.at,
      ]);
      for (const d of p.items) {
        if (
          findings.rowCount >= 1048576 ||
          journal.rowCount + d.lines.length > 1048576
        )
          throw Error("Register exceeds Excel row limits.");
        const amount = BigInt(d.amount);
        findings.addRow([
          e.id,
          d.id,
          d.description,
          d.category,
          d.treatment,
          excel(amount),
          compare(amount),
          d.basis,
          d.response,
          d.posting,
          d.balance,
          d.paper,
          register.status,
        ]);
        for (const line of d.lines) {
          const v = BigInt(line.cents);
          journal.addRow([
            e.id,
            d.id,
            d.balance,
            d.description,
            d.treatment,
            line.account,
            v > 0n ? excel(v) : null,
            v < 0n ? excel(-v) : null,
            register.status === "Reviewed" && d.treatment === "Corrected"
              ? "Yes"
              : "No",
          ]);
        }
      }
    }
    for (const b of register.adjustedBalances) {
      if (
        trial.rowCount + b.rows.length > 1048576 ||
        captions.rowCount + b.captions.length > 1048576
      )
        throw Error("Adjusted balances exceed Excel row limits.");
      const ref = [
        register.register[0].id,
        register.status === "Reviewed" ? "Reviewed" : "Preview only",
        b.id,
      ];
      for (const r of b.rows)
        trial.addRow([
          ...ref,
          b.source,
          r.account,
          excel(r.original),
          excel(r.change),
          excel(r.adjusted),
          excel(b.net),
        ]);
      for (const c of b.captions)
        captions.addRow([
          ...ref,
          b.mapping,
          c.caption,
          excel(c.original),
          excel(c.change),
          excel(c.adjusted),
          excel(c.prior),
          excel(c.delta),
          c.investigate ? "Yes" : "No",
        ]);
    }
    for (const t of [evaluation, findings, journal, trial, captions])
      t.columns.forEach((c) => {
        if (String(c.header).endsWith(" AUD"))
          c.numFmt = "#,##0.00;[Red](#,##0.00);0.00";
      });
    overview.addRow(["Misstatement evaluation", register.status]);
    overview.addRow([
      "Uncorrected amount source",
      register.status === "Reviewed" ? "Reviewed register" : "Workpapers only",
    ]);
  }
  if (audit.leads.length) {
    const percentage = (bp: bigint | null) =>
      bp === null
        ? null
        : bp > 999999999999999n || bp < -999999999999999n
          ? decimal(bp) + "%"
          : Number(bp) / 10000;
    const summary = tab("Lead schedules", [
      "Revision",
      "Ledger",
      "Trial balance revision",
      "Status",
      "Comparative source",
      "Threshold AUD",
      "Caption",
      "Accounts",
      "Current AUD",
      "Prior AUD",
      "Movement AUD",
      "Change %",
      "Investigate",
      "Explanation",
      "Conclusion",
      "Prepared by",
      "Reviewer",
      "Review date",
      "Retirement",
      "Current net AUD",
      "Prior net AUD",
      "Incomplete accounts",
    ]);
    const accounts = tab("Caption mapping", [
      "Revision",
      "Account",
      "Caption",
      "Current AUD",
      "Prior AUD",
      "Movement AUD",
      "Change %",
      "Investigate",
    ]);
    const links = tab("Schedule links", [
      "Revision",
      "Caption",
      "Workpaper ID",
      "Workpaper revision",
      "Title",
      "Assertion",
      "Risk",
      "Risk revision",
      "Procedure ID",
    ]);
    const byId = new Map(events.map((e) => [e.id, e]));
    const reviewsById = new Map(
      events.flatMap((e) =>
        e.payload.kind === "review" ? [[e.payload.revision, e] as const] : [],
      ),
    );
    for (const { group, status } of audit.leads)
      for (const e of group) {
        const p = e.payload;
        if (p.kind !== "lead") continue;
        const source = byId.get(p.balance)?.payload,
          ledger = byId.get(p.ledger)?.payload;
        if (source?.kind !== "balance" || ledger?.kind !== "ledger")
          throw Error(
            "Missing schedule source. Complete sync before exporting.",
          );
        const report = summarise(p, source.trial),
          reviewer = reviewsById.get(e.id);
        for (const c of report.captions) {
          if (
            summary.rowCount >= 1048576 ||
            accounts.rowCount + c.lines.length > 1048576 ||
            links.rowCount + c.papers.length > 1048576
          )
            throw Error("Too many schedule rows for Excel.");
          summary.addRow([
            e.id,
            ledger.source,
            p.balance,
            status,
            p.source,
            excel(p.threshold === null ? null : BigInt(p.threshold)),
            c.caption,
            c.lines.length,
            excel(c.current),
            excel(c.prior),
            excel(c.delta),
            percentage(c.bp),
            c.investigate ? "Yes" : "No",
            c.explanation,
            p.conclusion,
            e.by,
            reviewer?.by,
            reviewer?.at,
            p.retirement,
            excel(report.controls.current),
            excel(report.controls.prior),
            report.gaps,
          ]);
          for (const r of c.lines)
            accounts.addRow([
              e.id,
              r.account,
              c.caption,
              excel(r.current),
              excel(r.prior),
              excel(r.delta),
              percentage(r.bp),
              r.flagged ? "Yes" : "No",
            ]);
          for (const id of c.papers) {
            const paper = byId.get(id),
              work = paper?.payload;
            if (work?.kind !== "paper")
              throw Error(
                "Missing linked workpaper. Complete sync before exporting.",
              );
            links.addRow([
              e.id,
              c.caption,
              paper?.target,
              id,
              work.title,
              work.assertion,
              work.risk,
              work.response?.revision,
              work.response?.step,
            ]);
          }
        }
      }
    for (const i of [6, 9, 10, 11, 20, 21])
      summary.getColumn(i).numFmt = "#,##0.00";
    for (const i of [4, 5, 6]) accounts.getColumn(i).numFmt = "#,##0.00";
    summary.getColumn(12).numFmt = accounts.getColumn(7).numFmt = "0.00%";
    overview.addRow(["Lead schedules", audit.leads.length]);
    overview.addRow([
      "Schedules requiring attention",
      audit.leads.filter((l) => !["Reviewed", "Retired"].includes(l.status))
        .length,
    ]);
  }
  if (audit.balances.length) {
    const summaries = tab("Trial balance", [
      "Revision",
      "Ledger",
      "Ledger CSV SHA-256",
      "Trial balance",
      "Trial balance SHA-256",
      "Prepared by",
      "Prepared at",
      "Review status",
      "Exceptions",
      "Opening net AUD",
      "Closing net AUD",
      "Ledger net AUD",
      "Absolute differences AUD",
      "Missing TB accounts",
      "Investigation",
      "Conclusion",
      "Ledger event",
      "Ledger Parquet SHA-256",
    ]);
    const detail = tab("Account comparison", [
      "Revision",
      "Account",
      "Result",
      "Opening AUD",
      "Debits AUD",
      "Credits AUD",
      "Expected AUD",
      "Closing AUD",
      "Difference AUD",
    ]);
    for (const group of audit.balances)
      for (const e of group) {
        const p = e.payload,
          l = events.find((v) => v.id === e.target)?.payload;
        if (p.kind !== "balance" || l?.kind !== "ledger") continue;
        const result = compare(p);
        const review = state(e.target).status;
        summaries.addRow([
          e.id,
          l.source,
          l.sourceHash,
          p.source,
          p.sourceHash,
          e.by,
          e.at,
          review === "Pending" ? "Awaiting review" : review,
          result.exceptions,
          ...[
            result.opening,
            result.closing,
            result.debit - result.credit,
            result.absolute,
          ].map(excel),
          result.missing,
          p.investigation,
          p.conclusion,
          e.target,
          p.ledgerHash,
        ]);
        for (const r of result.rows) {
          if (detail.rowCount >= 1048576)
            throw Error("Too many account comparisons for one Excel sheet.");
          detail.addRow([
            e.id,
            r.account,
            r.status,
            ...[
              r.opening,
              r.debit,
              r.credit,
              r.expected,
              r.closing,
              r.difference,
            ].map(excel),
          ]);
        }
      }
    for (const [first, last, table] of [
      [10, 13, summaries],
      [4, 9, detail],
    ] as const) {
      for (let i = first; i <= last; i++)
        table.getColumn(i).numFmt = "#,##0.00;[Red](#,##0.00);0.00";
      table.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: table.rowCount, column: table.columnCount },
      };
    }
  }
  if (audit.risks.length) {
    const register = tab("Risk register", [
      "Risk ID",
      "Revision",
      "Area",
      "Description",
      "Assertions",
      "Likelihood",
      "Magnitude",
      "Assessed risk",
      "Fraud",
      "Assessment rationale",
      "Controls and reliance",
      "Risk owner",
      "Prepared by",
      "Date",
      "Status",
      "Reviewed procedures",
      "Planned procedures",
      "Uncovered assertions",
      "Retirement reason",
      "Reviewer",
      "Reviewed on",
    ]);
    const procedures = tab("Audit programme", [
      "Risk ID",
      "Risk revision",
      "Area",
      "Assertion",
      "Procedure ID",
      "Method",
      "Planned procedure",
      "Assigned to",
      "Timing",
      "Stage",
      "Workpaper revision",
      "Workpaper",
      "Linked risk revision",
      "Reviewer",
    ]);
    const reviewsById = new Map(
      events.flatMap((e) =>
        e.payload.kind === "review" ? [[e.payload.revision, e] as const] : [],
      ),
    );
    const tailored = audit.risks.some(({ e }) => programmeInfo(e))
      ? tab("Programme decisions", [
          "Risk revision",
          "Edition",
          "Area",
          "Question",
          "Answer",
          "Significant",
          "Fraud",
          "Control reliance",
          "Outsourced",
          "Basis",
          "Rule",
          "Trigger",
          "Assertion",
          "Suggested procedure",
          "Decision",
          "Exclusion reason",
          "Procedure ID",
          "Current response",
          "Change reason",
          "Status",
          "Risk reviewer",
          "Review scope",
          "Methodology title",
          "Firm edition",
          "Series",
          "Methodology revision",
          "Reporting period",
          "Period start",
          "Period end",
          "AUASB references",
          "Period assessment",
        ])
      : undefined;
    for (const { e, risk: r, status, steps, done, gaps } of audit.risks) {
      const reviewer = reviewsById.get(e.id);
      const info = programmeInfo(e);
      if (info && tailored) {
        const { basis, change } = info,
          { profile } = basis;
        for (const row of decisions(basis)) {
          const current = r.steps.find((s) => s.id === row.step);
          tailored.addRow([
            e.id,
            basis.version,
            r.area,
            scenarios[profile.area].question,
            profile.exposure,
            profile.significant,
            profile.fraud,
            profile.reliance,
            profile.outsourced,
            basis.reason,
            row.key,
            row.trigger,
            row.assertion,
            row.procedure,
            row.step ? "Included" : "Excluded",
            row.exclusion,
            row.step,
            current?.procedure ?? (row.step ? "Removed" : ""),
            change,
            status,
            reviewer?.by,
            reviewer?.payload.kind === "review" ? reviewer.payload.text : "",
            basis.edition?.title,
            basis.edition?.edition,
            basis.edition?.series,
            basis.edition?.revision,
            basis.edition?.period?.label ??
              (basis.edition ? "Legacy · no period" : undefined),
            basis.periodReview?.start,
            basis.periodReview?.end,
            basis.edition?.period?.standards,
            basis.periodReview?.note,
          ]);
        }
      }
      register.addRow([
        e.target,
        e.id,
        r.area,
        r.description,
        r.assertions.join(", "),
        r.likelihood,
        r.magnitude,
        r.assessment,
        r.fraud,
        r.rationale,
        r.controls,
        r.owner,
        e.by,
        e.at,
        status,
        done,
        steps.length,
        gaps.join(", "),
        r.retirement,
        reviewer?.by,
        reviewer?.at,
      ]);
      for (const { step, linked, stage } of steps) {
        for (const paper of linked.length ? linked : [undefined]) {
          const p = paper?.payload.kind === "paper" ? paper.payload : null;
          procedures.addRow([
            e.target,
            e.id,
            r.area,
            step.assertion,
            step.id,
            step.method,
            step.procedure,
            step.owner,
            step.timing,
            stage,
            paper?.id,
            p?.title,
            p?.response?.revision,
            paper && reviewsById.get(paper.id)?.by,
          ]);
        }
      }
      for (const assertion of gaps)
        procedures.addRow([
          e.target,
          e.id,
          r.area,
          assertion,
          null,
          null,
          null,
          null,
          null,
          r.retirement ? "Retired" : "Missing procedure",
        ]);
    }
    for (const t of [register, procedures])
      t.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: t.rowCount, column: t.columnCount },
      };
    overview.addRows([
      ["Registered risks", new Set(audit.risks.map((r) => r.e.target)).size],
      [
        "Risks needing work",
        new Set(audit.risks.filter((r) => !r.complete).map((r) => r.e.target))
          .size,
      ],
    ]);
  }
  if (audit.papers.length) {
    const papers = tab("Workpapers", [
      "Revision",
      "Title",
      "Reference",
      "Owner",
      "Risk",
      "Assessment",
      "Assertion",
      "Procedure",
      "Results",
      "Conclusion",
      "Misstatement AUD",
      "Corrected",
      "Status",
      "Row ID",
      "Decision revision",
      "Risk ID",
      "Risk revision",
      "Procedure ID",
      "Workpaper ID",
    ]);
    for (const g of audit.papers)
      for (const v of g) {
        const p = v.payload;
        if (p.kind !== "paper") continue;
        for (const ref of p.evidence.length ? p.evidence : [undefined]) {
          papers.addRow([
            v.id,
            p.title,
            p.standard,
            p.owner,
            p.risk,
            p.assessment,
            p.assertion,
            p.procedure,
            p.result,
            p.conclusion,
            decimal(p.adjustment),
            p.corrected,
            audit.invalid.has(v.target)
              ? "Reassess"
              : !p.ready
                ? "Draft"
                : state(v.target).status,
            ref?.row,
            ref?.revision,
            p.response?.risk,
            p.response?.revision,
            p.response?.step,
            v.target,
          ]);
        }
      }
  }
  if (audit.papers.length || register.register.length) {
    overview.addRows([
      ["Uncorrected net AUD", decimal(audit.net)],
      ["Uncorrected absolute AUD", decimal(audit.exposure)],
    ]);
  }
  for (const v of audit.thresholds) {
    const p = v.payload;
    if (p.kind === "threshold") {
      const l = levels(p.benchmark, p.rate, p.performance);
      overview.addRows([
        ["Materiality basis", p.basis],
        ["Benchmark AUD", decimal(p.benchmark)],
        ["Overall AUD", decimal(l.overall)],
        ["Performance AUD", decimal(l.performance)],
        ["Rationale", p.rationale],
        ["Review", state(v.target).status],
      ]);
    }
  }
  if (events.some((e) => e.payload.kind === "sample")) {
    const samples = tab("Samples", [
      "Method",
      "Population",
      "Fingerprint",
      "Seed",
      "Rationale",
      "Selection",
      "Transaction ID",
      "Sample ID",
    ]);
    for (const e of events) {
      const p = e.payload;
      if (p.kind === "sample")
        p.selected.forEach((id, i) =>
          samples.addRow([
            p.method,
            p.count,
            p.population,
            p.seed,
            p.rationale,
            i + 1,
            id,
            e.id,
          ]),
        );
    }
  }
  if (audit.evaluations.length) {
    const summaries = tab("Sample evaluations", [
      "Sample ID",
      "Revision",
      "Status",
      "Method",
      "Draws",
      "Distinct items",
      "Observed net AUD",
      "Observed absolute AUD",
      "Projected over AUD",
      "Projected under AUD",
      "Projected net AUD",
      "Projected absolute AUD",
      "Tolerance AUD",
      "At or above tolerance",
      "Use for coverage",
      "Sampling risk and response",
      "Conclusion",
      "Prepared by",
      "Prepared at",
      "Reviewer",
      "Review date",
    ]);
    const tests = tab("Sample findings", [
      "Revision",
      "Transaction ID",
      "Supplier",
      "Invoice",
      "Hits",
      "Recorded AUD",
      "Audited AUD",
      "Difference AUD",
      "Projection weight",
      "Finding",
      "Decision revision",
    ]);
    const byId = new Map(events.map((e) => [e.id, e]));
    const listing = new Map(rows.map((r) => [r.id, r]));
    function cell(cents: bigint | number | undefined | null) {
      if (cents == null) return null;
      return cents > 999999999999999n || cents < -999999999999999n
        ? decimal(cents)
        : Number(cents) / 100;
    }
    for (const { group, status } of audit.evaluations)
      for (const e of group) {
        const p = e.payload,
          s = byId.get(e.target)?.payload;
        if (p.kind !== "evaluation" || s?.kind !== "sample") continue;
        const selected = hits(s);
        const r =
          p.ready &&
          !p.retired &&
          ["Reviewed", "Awaiting review"].includes(status)
            ? project(rows, s, p.tests, p.tolerance!)
            : undefined;
        const weights = new Map(r?.lines.map((l) => [l.row.id, l.weight]));
        const reviewer = events.find(
          (v) => v.payload.kind === "review" && v.payload.revision === e.id,
        );
        summaries.addRow([
          e.target,
          e.id,
          p.retired && status === "Awaiting review"
            ? "Retirement pending"
            : status,
          s.method,
          s.size,
          selected.size,
          ...[
            r?.observed,
            r?.observedAbsolute,
            r?.over,
            r?.under,
            r?.net,
            r?.gross,
            p.tolerance,
          ].map(cell),
          r?.atLimit,
          audit.samplingScope && status === "Reviewed" && p.scope,
          p.assessment,
          p.conclusion,
          e.by,
          e.at,
          reviewer?.by,
          reviewer?.at,
        ]);
        for (const t of p.tests) {
          const row = listing.get(t.row)!;
          if (tests.rowCount >= 1048576)
            throw Error("Too many sample findings for one Excel sheet.");
          tests.addRow([
            e.id,
            t.row,
            row.supplier,
            row.invoice,
            selected.get(t.row),
            cell(row.cents),
            cell(t.audited),
            cell(
              t.audited === null ? null : BigInt(row.cents) - BigInt(t.audited),
            ),
            weights.get(t.row),
            t.finding,
            t.revision,
          ]);
        }
      }
    for (const [first, last, table] of [
      [7, 13, summaries],
      [6, 8, tests],
    ] as const) {
      for (let i = first; i <= last; i++)
        table.getColumn(i).numFmt = "#,##0.00;[Red](#,##0.00);0.00";
      table.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: table.rowCount, column: table.columnCount },
      };
    }
    overview.addRows([
      [
        "Transaction coverage",
        audit.samplingScope
          ? "Reviewed sampling scope"
          : "Full transaction review",
      ],
      [
        "Sample estimates",
        "Point estimates only. Do not add to observed errors or workpaper adjustments.",
      ],
    ]);
  }
  for (const e of audit.signed) {
    const p = e.payload;
    if (p.kind === "checkpoint")
      overview.addRows([
        ["Conclusion", p.summary],
        ["Quality review", p.quality],
        ["Reporting position", p.report],
        ["Assessed by", e.by],
        ["Assessment date", e.at],
      ]);
  }
  for (const e of events) {
    const p = e.payload;
    if (p.kind === "eng")
      overview.addRows([
        ["Client", p.name],
        ["Period", p.period],
        ["Procedure", "Agree transactions to invoices"],
      ]);
    if (
      p.kind === "plan" &&
      state(e.target).versions.some((v) => v.id === e.id)
    )
      overview.addRows(Object.entries(p));
    if (p.kind === "batch") {
      imports.addRow([
        p.source,
        p.count,
        decimal(BigInt(p.total)),
        p.rejected.length,
      ]);
      p.rejected.forEach((s) => imports.addRow([p.source, "", "", s]));
    }
    if (["decision", "review", "note"].includes(p.kind))
      reviews.addRow([
        e.target,
        e.by,
        e.at,
        p.kind,
        JSON.stringify(p),
        e.id,
        JSON.stringify(e.extensions?.["org.openaudit.thread"] ?? null),
      ]);
  }
  const findings = [...audit.claims.versions, ...audit.laws.versions].flatMap(
    (e) =>
      e.payload.kind === "laws" || e.payload.kind === "claims"
        ? (e.payload.contracts ?? []).map((f) => ({ e, f }))
        : [],
  );
  if (findings.length) {
    const sheet = tab("Contract findings", [
      "Register",
      "Revision",
      "Topic",
      "Quotation",
      "Reason",
      "Link",
      "Source",
      "Paragraph",
      "SHA-256",
      "Document revision",
    ]);
    for (const { e, f } of findings) {
      const doc = events.find((v) => v.id === f.doc);
      if (!doc || doc.payload.kind !== "doc") throw Error("Missing agreement");
      sheet.addRow([
        e.payload.kind,
        e.id,
        f.topic,
        f.quote,
        f.reason,
        f.kind + " " + (f.link ?? ""),
        {
          text: doc.payload.value.name + " · p. " + f.region.page,
          hyperlink: "evidence/" + doc.target + ".pdf#page=" + f.region.page,
        },
        f.paragraph,
        f.hash,
        f.doc,
      ]);
    }
  }
  addExchange(book, events);
  const allocations = events.some(
    (e) => e.extensions?.[allocationKey] !== undefined,
  )
    ? tab("Allocations", [
        "Transaction",
        "Decision",
        "Document",
        "SHA-256",
        "Applied AUD",
        "Remaining AUD",
        "Review",
      ])
    : undefined;
  const ledger = usage(events);
  let products: Excel.Worksheet | undefined, bank: Excel.Worksheet | undefined;
  for (const e of events) {
    if (e.payload.kind === "doc") {
      const v = details(e);
      if (!v) continue;
      for (const l of v.lines) {
        products ??= tab("Invoice items", [
          "Source",
          "Type",
          "Page",
          "Line",
          "Description",
          "Quantity",
          "Unit price",
          "Printed amount",
          "SHA-256",
          "Layout",
          "Checks",
        ]);
        if (products.rowCount >= 1048576)
          throw Error("Too many items for one sheet.");
        products.addRow([
          {
            text: e.payload.value.name,
            hyperlink: "evidence/" + e.target + ".pdf#page=" + l.page,
          },
          v.kind,
          l.page,
          l.line,
          l.description,
          l.quantity,
          l.unit,
          excel(BigInt(l.cents)),
          e.payload.value.hash,
          v.layout?.name,
          v.warnings.join(" "),
        ]);
      }
    }
    const entry = e.extensions?.[bankKey];
    if (
      e.payload.kind === "paper" &&
      !e.parents.length &&
      entry &&
      typeof entry === "object" &&
      !Array.isArray(entry) &&
      Array.isArray(entry.lines)
    ) {
      bank ??= tab("Bank reconciliation", [
        "Original draft",
        "Source SHA-256",
        "Statement line",
        "Date",
        "Reference",
        "Signed AUD",
        "Transaction IDs",
        "Listing sign",
        "Opening",
        "Closing",
      ]);
      for (const l of entry.lines) {
        if (
          !l ||
          typeof l !== "object" ||
          Array.isArray(l) ||
          typeof l.cents !== "number" ||
          !Number.isSafeInteger(l.cents) ||
          !Array.isArray(l.rows)
        )
          throw Error("Invalid bank line");
        bank.addRow([
          e.id,
          String(entry.hash),
          String(l.line),
          String(l.date),
          String(l.reference),
          excel(BigInt(l.cents)),
          l.rows.join(", ") || "Outstanding",
          String(entry.direction),
          String(entry.opening),
          String(entry.closing),
        ]);
      }
    }
  }
  const disclosures = events.filter(
    (e) => e.extensions?.[disclosureKey] !== undefined,
  );
  if (disclosures.length) {
    const sheet = tab("Disclosure assessments", [
      "Revision",
      "Report",
      "Template",
      "Edition",
      "Prepared by",
      "Period start",
      "Period end",
      "Profile",
      "Decision",
      "Authority",
      "Rationale",
      "Wording SHA-256",
      "Topic",
      "Guidance",
      "Status",
      "Reference or reason",
      "Note",
      "Caption",
    ]);
    for (const e of disclosures) {
      const d = disclosure.parse(e.extensions![disclosureKey]),
        a = d.assessment,
        topics = questions(d.template);
      d.items.forEach((v, i) =>
        sheet.addRow([
          e.id,
          d.report,
          d.template,
          a?.edition ?? "Legacy",
          d.preparer,
          a?.start,
          a?.end,
          a?.profile,
          a?.decision,
          a?.authority,
          a?.rationale,
          a?.wording,
          v.topic,
          a ? topics[i].hint : undefined,
          v.status,
          v.reference,
          v.note?.number,
          v.note?.caption,
        ]),
      );
    }
  }
  const responses = disclosures.flatMap((e) => {
    const d = disclosure.parse(e.extensions![disclosureKey]);
    return (d.assessment?.evidence?.returns ?? []).map((link) => ({
      e,
      d,
      link,
    }));
  });
  if (responses.length) {
    const byId = new Map(events.map((e) => [e.id, e]));
    const sheet = tab("Disclosure returns", [
      "Disclosure revision",
      "Reporting revision",
      "Template",
      "Accounts preparer",
      "Assessor",
      "Return revision",
      "Returned file",
      "SHA-256",
      "Compared by",
      "Return review",
      "Reviewed by",
      "Primary topic",
      "Conclusion",
    ]);
    for (const { e, d, link } of responses) {
      const r = returnRecord(byId.get(link.revision))!;
      sheet.addRow([
        e.id,
        d.report,
        d.template,
        d.assessment!.evidence!.accountsBy,
        d.preparer,
        link.revision,
        r.file,
        r.word ?? r.workbook,
        r.checkedBy,
        link.review,
        byId.get(link.review)?.by,
        d.items[link.topic - 1].topic,
        link.conclusion,
      ]);
    }
  }
  const specialists = events.filter(
    (v) => v.extensions?.[specialistKey] !== undefined,
  );
  if (specialists.length) {
    const specialistIds = new Set(specialists.map((e) => e.id));
    const observations = tab("Specialist observations", [
      "Revision",
      "Source SHA-256",
      "Practice",
      "Row",
      "Reference",
      "Quantity",
      "Rate",
      "Expected",
      "Observed",
      "Difference",
      "Flag",
      "Outcome",
      "Supporting reference",
      "Reason",
    ]);
    const checks = tab("Specialist schedules", [
      "Revision",
      "Target",
      "Previous assessment",
      "Practice",
      "Source SHA-256",
      "Checked by",
      "Submitted",
      "Context",
      "Criteria",
      "Units",
      "Owner",
      "Due",
      "Response",
      "Observations",
      "Flagged",
      "Escalated",
    ]);
    const approvals = tab("Specialist reviews", [
      "Revision",
      "Review",
      "Reviewer",
      "Date",
      "Scope",
      "Source replay",
    ]);
    for (const e of specialists) {
      const d = specialistRecord(e)!;
      const indexed = new Map(d.followUp?.answers.map((a) => [a.reference, a]));
      const rows = inspectSchedule(d.practice, d.rows);
      if (observations.rowCount + rows.length > 1048576)
        throw Error(
          "Specialist history exceeds the Excel row limit. Keep the full verified portable file.",
        );
      checks.addRow([
        e.id,
        e.target,
        d.followUp?.previous,
        d.practice,
        d.hash,
        d.followUp?.by,
        e.payload.kind === "paper" && e.payload.ready ? "Yes" : "No",
        d.followUp?.context,
        d.criteria,
        d.units,
        d.owner,
        d.due,
        d.response,
        rows.length,
        rows.filter((v) => v.flagged).length,
        d.followUp?.answers.filter((v) => v.outcome === "Escalated").length ??
          0,
      ]);
      for (const r of rows) {
        const a = indexed.get(r.reference);
        observations.addRow([
          e.id,
          d.hash,
          d.practice,
          r.line,
          r.reference,
          r.quantity,
          r.rate,
          r.expected,
          r.observed,
          r.difference,
          r.flagged ? "Yes" : "No",
          a?.outcome ?? (r.flagged ? "Pending" : ""),
          a?.evidence,
          a?.reason,
        ]);
      }
    }
    for (const e of events) {
      const p = e.payload;
      if (p.kind === "review" && specialistIds.has(p.revision))
        approvals.addRow([
          p.revision,
          e.id,
          e.by,
          e.at,
          p.text,
          e.extensions?.[specialistReplay] ? "Recorded" : "Legacy",
        ]);
    }
  }
  const comparativePapers = events.filter(
    (e) => e.extensions?.[comparativeKey] !== undefined,
  );
  if (comparativePapers.length) {
    const sheet = tab("Comparative reviews", [
      "Workpaper",
      "Revision",
      "Previous check",
      "Report",
      "Prior report",
      "Checked by",
      "Changes",
      "Prior snapshot SHA-256",
      "Comparison SHA-256",
      "Canonical schedule SHA-256",
      "Prepared by",
      "Stage",
      "Reviewer",
      "Reviewed at",
      "Extent and outcome",
    ]);
    const reviews = new Map<string, Event[]>();
    for (const e of events)
      if (e.payload.kind === "review") {
        const key = e.payload.revision;
        reviews.set(key, [...(reviews.get(key) ?? []), e]);
      }
    for (const e of comparativePapers) {
      const r = comparativeRecord(e)!;
      for (const v of reviews.get(e.id) ?? [undefined])
        sheet.addRow([
          e.target,
          e.id,
          r.previous,
          r.report,
          r.prior,
          r.checkedBy,
          r.changes,
          r.snapshot,
          r.comparison,
          r.schedule,
          e.by,
          e.payload.kind === "paper" && e.payload.ready ? "Submitted" : "Draft",
          v?.by,
          v?.at,
          v?.payload.kind === "review" ? v.payload.text : "",
        ]);
    }
  }
  const comparisons = events.filter(
    (e) => e.extensions?.[digitalKey] !== undefined,
  );
  if (comparisons.length) {
    const lookup = new Map(events.map((e) => [e.id, e]));
    const log = tab("Digital facts", [
      "Revision",
      "Previous comparison",
      "Report",
      "Checked by",
      "File",
      "Instance SHA-256",
      "Taxonomy SHA-256",
      "Concept",
      "Statement",
      "Caption",
      "Note",
      "Period",
      "Reviewed AUD",
      "Returned AUD",
      "Difference AUD",
      "Status",
      "Explanation",
      "Context",
    ]);
    for (const e of comparisons) {
      const d = digitalRecord(e)!;
      const prior = d.previous ? lookup.get(d.previous) : undefined;
      const earlier = new Map(
        previousDifferences(d, prior).map((r) => [r.concept + r.context, r]),
      );
      if (log.rowCount + d.rows.length > 1048576)
        throw Error("Digital fact history exceeds the Excel row limit.");
      for (const r of d.rows) {
        const old = earlier.get(r.concept + r.context);
        log.addRow([
          e.id,
          d.previous,
          d.report,
          d.checkedBy,
          d.file,
          d.instanceHash,
          d.taxonomyHash,
          r.concept,
          r.statement,
          r.label,
          r.note,
          r.period,
          r.expected,
          r.observed,
          r.difference,
          old
            ? "No longer seen"
            : r.difference === "0.00"
              ? "Agreed"
              : r.explanation
                ? "Explained"
                : "Open",
          old ? old.explanation : r.explanation,
          r.context,
        ]);
      }
    }
  }
  const returns = events.filter(
    (e) => e.extensions?.[returnedKey] !== undefined,
  );
  if (returns.length) {
    const log = tab("Returned accounts", [
      "Revision",
      "Previous check",
      "Baseline changed",
      "Report",
      "Template",
      "Checked by",
      "Returned file",
      "File SHA-256",
      "Preparation SHA-256",
      "Checks",
      "Status",
      "Location",
      "Check",
      "Item",
      "Expected",
      "Returned",
      "Explanation",
    ]);
    for (const e of returns) {
      const v = returnRecord(e)!;
      const ref = [
        e.id,
        v.previous,
        v.restart ? "Yes" : "No",
        v.report,
        v.template,
        v.checkedBy,
        v.file,
        v.word ?? v.workbook,
        v.preparation,
        v.checks,
      ];
      if (!v.findings.length) log.addRow([...ref, "No differences"]);
      for (const f of v.findings)
        log.addRow([
          ...ref,
          f.explanation ? "Explained" : "Open",
          f.cell,
          f.check,
          f.label,
          f.expected,
          f.observed,
          f.explanation,
        ]);
      for (const f of v.cleared)
        log.addRow([
          ...ref,
          "No longer seen",
          f.cell,
          f.check,
          f.label,
          f.expected,
          f.observed,
          f.explanation,
        ]);
    }
  }
  const checks = events.filter((e) => e.extensions && checkRecord(e));
  if (checks.length) {
    const log = tab("Statement checks", [
      "Workpaper revision",
      "Source PDF",
      "SHA-256",
      "Tolerance (cents)",
      "Rows",
      "Finding",
      "Check",
      "Observed",
      "Expected",
      "Response",
      "No longer detected",
      "Outside retest scope",
    ]);
    const inputs = tab("Statement scope", [
      "Revision",
      "Method",
      "Page and transcribed row",
      "Lead caption outside scope",
    ]);
    for (const e of checks) {
      const r = checkRecord(e)!;
      const rows =
        r.transcription?.split(/\r?\n/).filter((v) => v.trim()) ?? [];
      for (let i = 0; i < Math.max(1, rows.length, r.omitted?.length || 0); i++)
        inputs.addRow([
          e.id,
          r.transcription ? "Transcribed" : "Digital PDF",
          rows[i],
          r.omitted?.[i],
        ]);
      for (const f of r.findings.length ? r.findings : [undefined]) {
        const page = f?.page ?? 1;
        log.addRow([
          e.id,
          {
            text: "Page " + page,
            hyperlink: "evidence/" + r.doc + ".pdf#page=" + page,
          },
          r.hash,
          r.tolerance,
          r.count,
          f?.label ?? "No findings",
          f?.issue,
          f?.observed,
          f?.expected,
          f?.resolution,
          r.cleared.length,
          r.skipped.length,
        ]);
      }
    }
  }
  for (const d of docs) zip.file("evidence/" + d.id + ".pdf", bytes(d.data));
  for (const r of rows) {
    const { status, decision } = state(r.id);
    if (allocations && decision?.status === "Matched") {
      const rev = state(r.id).versions[0];
      for (const a of portions(rev, ledger.byId)) {
        const source = ledger.byId.get(a.doc)!;
        allocations.addRow([
          r.id,
          rev.id,
          source.name,
          source.hash,
          excel(BigInt(a.cents)),
          excel(BigInt(source.cents) - (ledger.used.get(source.hash) ?? 0n)),
          ledger.problems.has(r.id) ? "Conflict" : "",
        ]);
      }
    }
    const line = testing.addRow([
      r.id,
      r.supplier,
      r.invoice,
      r.date,
      Math.abs(r.cents) < 1e15 ? r.cents / 100 : decimal(r.cents),
      status,
      decision?.reason,
      r.source,
      r.line,
    ]);
    line.getCell(5).numFmt = "#,##0.00";
    if (decision?.status !== "Matched")
      exceptions.addRow([r.id, r.supplier, status, decision?.reason]);
    if (decision?.links.length) {
      line.getCell(10).value = {
        text: decision.links.length + " documents",
        hyperlink: "#'Evidence'!A" + (evidence.rowCount + 1),
      };
    }
    for (const l of decision?.links || []) {
      const d = docs.find((x) => x.id === l.doc)!,
        b = l.region;
      let link;
      if (b) {
        const { canvas } = await render(d.data, b.page);
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#ffcc0055";
        ctx.fillRect(
          b.x * canvas.width,
          b.y * canvas.height,
          b.w * canvas.width,
          b.h * canvas.height,
        );
        const path = "evidence/" + r.id + "-" + d.id + ".png";
        zip.file(path, canvas.toDataURL().split(",")[1], { base64: true });
        link = { text: "View highlight", hyperlink: path };
      }
      evidence.addRow([
        r.id,
        d.name,
        { text: "Open PDF", hyperlink: "evidence/" + d.id + ".pdf" },
        b?.page,
        JSON.stringify(b),
        link,
        d.hash,
      ]);
    }
  }
  if (exercise)
    insertMarker(zip, "evidence-" + crypto.randomUUID(), location.origin);
  zip.file("Working paper.xlsx", await book.xlsx.writeBuffer());
  return zip.generateAsync({ type: "uint8array" });
}
