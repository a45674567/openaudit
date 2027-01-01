import {
  specialistEvent,
  checkSpecialist,
  replayKey as specialistReplay,
  replayMatches as specialistMatches,
} from "./specialist-review.ts";
import {
  assessed,
  disclosureAuthor,
  validateAssessment,
} from "./disclosure-impact.ts";
import {
  comparativeKey,
  replayKey,
  comparativeRecord,
  replayMatches,
  validateComparative,
} from "./comparative-review.ts";
import {
  digitalKey,
  digitalRecord,
  validateDigital,
} from "./digital-review.ts";
import { reviewIssue } from "./standards.ts";
import { identity } from "./quality.ts";
import { recheckKey, verifyRecheck } from "./group.ts";
import { groupKey, reviewGroup } from "./organisation.ts";
import {
  returned,
  returnedKey,
  returnRecord,
  retest,
  wordEvent,
} from "./returned.ts";
import {
  programmeKey,
  touchesProgramme,
  validateProgrammes,
} from "./programme.ts";
import { controlKey, validateDesign } from "./designer.ts";
import { receiptKey, checkReceiptGroups } from "./intake.ts";
import { z } from "zod";
import { specialistKey } from "./specialist-tests.ts";
import {
  disclosure,
  disclosureKey,
  checkDisclosureLinks,
} from "./disclosures.ts";
import type { Event } from "./core.ts";
import { comparative, openingKey, sourceKey, trialSource } from "./accounts.ts";
import {
  transcribeStatement,
  verifyLines,
  basisSchema,
  sourcesKey,
  checksKey,
  record,
} from "./verification.ts";

export const resolutionKey = "org.openaudit.paper-resolution";
const resolution = z.strictObject({
  start: z.uuid(),
  reason: z.string().trim().min(1).max(1500),
});
export function hasWorkbenchLinks(e: Event) {
  return [
    programmeKey,
    receiptKey,
    controlKey,
    resolutionKey,
    openingKey,
    sourceKey,
    sourcesKey,
    checksKey,
    disclosureKey,
    digitalKey,
    comparativeKey,
    replayKey,
    returnedKey,
    groupKey,
    recheckKey,
    specialistKey,
    specialistReplay,
  ].some((key) => e.extensions?.[key] !== undefined);
}

// Validate original revisions, including superseded work. Currentness is
// a separate readiness check so a legitimate historic file still opens.
export function validateWorkbenchLinks(history: Event[], batch = history) {
  if (batch.some(touchesProgramme)) validateProgrammes(history);
  if (!batch.some(hasWorkbenchLinks)) return;
  if (batch.some((e) => e.extensions?.[receiptKey] !== undefined))
    checkReceiptGroups(history);
  const byId = new Map(history.map((e) => [e.id, e]));
  const documents = new Map(
    history.filter((e) => e.payload.kind === "doc").map((e) => [e.target, e]),
  );
  const reviews = new Set<string>();
  for (const v of history)
    if (v.payload.kind === "review") {
      const original = byId.get(v.payload.revision);
      if (
        original &&
        specialistEvent(original) &&
        (reviewIssue(v, original) || !specialistMatches(v, original))
      )
        throw Error("Obtain independent specialist replay and review.");
      if (
        original &&
        assessed(original) &&
        (reviewIssue(v, original) || disclosureAuthor(original, v.by))
      )
        throw Error("Obtain independent disclosure review.");
      if (
        original?.extensions?.[comparativeKey] !== undefined &&
        (reviewIssue(v, original) || !replayMatches(v, original))
      )
        throw Error(
          "Independently replay the comparative schedule before approval.",
        );
      if (
        original &&
        wordEvent(original) &&
        (reviewIssue(v, original) ||
          identity(v.by) === identity(returnRecord(original)!.checkedBy))
      )
        throw Error("Obtain independent review of the Word comparison.");
      if (original?.payload.kind === "report" && !reviewIssue(v, original))
        reviews.add(original.id);
      if (
        original?.extensions?.[digitalKey] !== undefined &&
        (reviewIssue(v, original) ||
          identity(v.by) === identity(digitalRecord(original)!.checkedBy))
      )
        throw Error("Obtain independent review of the digital comparison.");
    }
  for (const e of batch) {
    const { extensions: info, payload: p } = e;
    if (p.kind === "paper" || assessed(e)) validateAssessment(e, byId);
    if (
      p.kind === "paper" &&
      info?.[digitalKey] === undefined &&
      e.parents.some(
        (id) => byId.get(id)?.extensions?.[digitalKey] !== undefined,
      )
    )
      throw Error("Keep the linked digital comparison on the workpaper.");
    const wordParents =
      p.kind === "paper"
        ? e.parents
            .map((id) => byId.get(id))
            .filter((v): v is Event => !!v && wordEvent(v))
        : [];
    if (wordParents.length && !wordEvent(e))
      throw Error("Keep the Word comparison attached.");
    if (wordEvent(e)) {
      const data = returned.parse(info![returnedKey]);
      if (
        p.kind !== "paper" ||
        !reviews.has(data.report) ||
        !identity(data.checkedBy) ||
        info?.[digitalKey] !== undefined ||
        info?.[comparativeKey] !== undefined
      )
        throw Error("Use a separate Word workpaper with a reviewed report.");
      if (p.ready && data.findings.some((f) => !f.explanation))
        throw Error("Resolve the open Word differences before submission.");
      const inherited = wordParents.some(
        (parent) =>
          parent.eng === e.eng &&
          parent.target === e.target &&
          JSON.stringify(returnRecord(parent)) === JSON.stringify(data),
      );
      if (
        !inherited &&
        (p.ready ||
          identity(e.by) !== identity(data.checkedBy) ||
          (data.previous === null
            ? e.parents.length !== 0
            : e.parents.length !== 1 ||
              wordParents[0]?.id !== data.previous ||
              data.previous === e.id))
      )
        throw Error(
          "Check the Word comparison history and save under the checker’s name.",
        );
    }
    checkSpecialist(e, byId);
    validateComparative(e, byId);
    const check = comparativeRecord(e);
    if (check && info?.[digitalKey] !== undefined)
      throw Error("Use separate digital and comparative workpapers.");
    if (check || info?.[digitalKey] !== undefined) {
      const record = check ?? digitalRecord(e)!;
      if (!reviews.has(record.report))
        throw Error("Check the independently reviewed reporting source.");
      const r = byId.get(record.report)?.payload;
      if (
        r?.kind !== "report" ||
        JSON.stringify(info?.[sourcesKey]) !==
          JSON.stringify([
            r.balance,
            r.lead,
            ...(r.register ? [r.register] : []),
          ])
      )
        throw Error("Check the financial revisions for this comparison.");
      if (!check) validateDigital(e, byId);
    }
    if (!info) continue;
    if (info[recheckKey] !== undefined) verifyRecheck(e, byId);
    if (info[groupKey] !== undefined) {
      if (p.kind !== "paper")
        throw Error("Expected a group preparation workpaper.");
      reviewGroup(info[groupKey]);
    }

    if (info[resolutionKey] !== undefined) {
      const detail = resolution.parse(info[resolutionKey]);
      if (
        p.kind !== "paper" ||
        e.parents.length < 2 ||
        !e.parents.includes(detail.start) ||
        new Set(e.parents).size !== e.parents.length ||
        e.parents.some((id) => {
          const v = byId.get(id);
          return (
            !v ||
            id === e.id ||
            v.eng !== e.eng ||
            v.target !== e.target ||
            v.payload.kind !== "paper"
          );
        })
      )
        throw Error(
          "Reconciliation must identify competing versions of this workpaper.",
        );
    }
    if (info[openingKey] !== undefined) {
      const rows = comparative.parse(info[openingKey]);
      if (
        p.kind !== "eng" ||
        new Set(rows.map((r) => r.account)).size !== rows.length
      )
        throw Error("Invalid carried balances.");
    }
    if (info[sourceKey] !== undefined) {
      const source = trialSource(e);
      if (
        p.kind !== "balance" ||
        !source ||
        source.prior.length !== p.trial.length ||
        source.prior.some((r, i) => r.account !== p.trial[i].account) ||
        (source.rejected.length && !p.investigation.trim())
      )
        throw Error("Check trial balance import and investigation.");
    }
    if (info[sourcesKey] !== undefined) {
      const ids = basisSchema.parse(info[sourcesKey]);
      const [balance, lead, register] = ids.map((id) => byId.get(id));
      if (
        p.kind !== "paper" ||
        balance?.payload.kind !== "balance" ||
        lead?.payload.kind !== "lead" ||
        lead.payload.balance !== balance.id ||
        lead.eng !== e.eng ||
        balance.eng !== e.eng ||
        (ids.length === 3 &&
          (register?.payload.kind !== "register" || register.eng !== e.eng))
      )
        throw Error("Invalid workpaper financial source.");
    }
    if (info[controlKey] !== undefined) validateDesign(history, e, byId);
    if (info[returnedKey] !== undefined) {
      const data = returned.parse(info[returnedKey]);
      if (data.previous) {
        const prior = byId.get(data.previous);
        if (
          !prior ||
          !(
            e.parents.includes(data.previous) ||
            e.parents.some(
              (id) =>
                JSON.stringify(returnRecord(byId.get(id))) ===
                JSON.stringify(data),
            )
          ) ||
          prior.target !== e.target ||
          prior.eng !== e.eng ||
          prior.payload.kind !== "paper" ||
          !returnRecord(prior)
        )
          throw Error("Missing prior returned accounts check.");
        const expected = retest(
          { ...data, restart: false, cleared: [] },
          prior,
        );
        if (
          data.restart !== expected.restart ||
          JSON.stringify(data.cleared) !== JSON.stringify(expected.cleared)
        )
          throw Error("Check the history of returned accounts exceptions.");
      }
    }
    for (const key of [disclosureKey, returnedKey]) {
      if (info[key] === undefined) continue;
      const data =
        key === disclosureKey
          ? disclosure.parse(info[key])
          : returned.parse(info[key]);
      const report = byId.get(data.report),
        r = report?.payload;
      if (key === disclosureKey && r?.kind === "report")
        checkDisclosureLinks(disclosure.parse(info[key]), r);
      if (
        p.kind !== "paper" ||
        r?.kind !== "report" ||
        report?.eng !== e.eng ||
        !r.ready ||
        JSON.stringify(info[sourcesKey]) !==
          JSON.stringify([
            r.balance,
            r.lead,
            ...(r.register ? [r.register] : []),
          ])
      )
        throw Error(
          key === disclosureKey
            ? "Check disclosure reporting source."
            : "Check returned accounts reporting source.",
        );
    }
    if (info[checksKey] !== undefined) {
      const checks = record.parse(info[checksKey]);
      const doc = documents.get(checks.doc);
      const pdf = doc?.payload.kind === "doc" && doc.payload.value;
      if (
        p.kind !== "paper" ||
        !pdf ||
        doc?.eng !== e.eng ||
        pdf.hash !== checks.hash ||
        !pdf.annualPages ||
        checks.findings.some((f) => f.page > pdf.annualPages!)
      )
        throw Error("Check statement document, hash and page links.");
      if (
        checks.transcription &&
        verifyLines(
          transcribeStatement(checks.transcription, pdf.annualPages),
          [],
        ).count !== checks.count
      )
        throw Error("Statement row count changed.");
    }
  }
}
