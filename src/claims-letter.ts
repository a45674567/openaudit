import { wordDraft } from "./word.ts";
import { enquiryLetterIssue, type Claims, type Enquiry } from "./claims.ts";

export async function counselLetter(
  p: Claims,
  r: Enquiry,
  entity: string,
  revision: string,
) {
  const error = enquiryLetterIssue(p, r);
  if (error) throw Error(error);
  const external = r.route === "External";
  return wordDraft((para) => [
    para(
      "OPENAUDIT    /    SYNTHETIC DRAFT    /    DO NOT ISSUE",
      18,
      true,
      "905020",
    ),
    para(
      external ? "Legal enquiry" : "In-house counsel representation request",
      38,
      true,
      "183A63",
    ),
    para(entity, 28, true),
    para("Date   ____________________"),
    para("To " + r.counsel + "\n" + r.address),
    para("Financial report for the period ended " + p.periodEnd, 22, true),
    para(
      "For the audit of our financial report, we authorise you to reply directly to our auditor by " +
        r.due +
        ". Please state the date through which your response is current.",
    ),
    para(p.replyTo, 22, true),
    ...(r.items.length
      ? [
          para("Management’s evaluation", 24, true),
          ...p.matters
            .filter((m) => r.items.includes(m.id))
            .flatMap((m) => [para(m.title, 22, true), para(m.management)]),
          para(
            "Please comment on the completeness and reasonableness of these evaluations, identifying any differences and the basis for them.",
          ),
        ]
      : []),
    para(
      "Please identify " +
        (r.items.length ? "other " : "") +
        "actual or possible litigation and claims you are handling for us. Describe their status, likely outcome and estimated financial implications, including costs where practicable. Explain any limitations on your response.",
    ),
    para("For and on behalf of " + entity, 22, true),
    para(
      "Authorised by   ____________________     Position   ____________________",
    ),
    para(
      "Signature   _______________________     Date   ______________________",
    ),
    para(
      "Enquiry " + r.id + "    /    Revision " + revision,
      16,
      false,
      "536A82",
    ),
  ]);
}
