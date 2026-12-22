import {
  contentIssue,
  included,
  significant,
  topicFields,
  type Governance,
  type Communication,
} from "./governance.ts";
import { wordDraft } from "./word.ts";
export async function communicationLetter(
  p: Governance,
  c: Communication,
  entity: string,
  revision: string,
) {
  const problem = contentIssue(p, c);
  if (problem || c.channel !== "Written")
    throw Error(problem || "Choose a written communication.");
  const docs = included(p, c);
  return wordDraft((para) => [
    para(
      "OPENAUDIT    /    SYNTHETIC DRAFT    /    DO NOT ISSUE",
      18,
      true,
      "905020",
    ),
    para(
      c.audience === "Management"
        ? "Management letter"
        : "Communication with those charged with governance",
      34,
      true,
      "183A63",
    ),
    para(entity + "    /    Period ended " + p.periodEnd, 22, true),
    para("To " + c.recipient + "\nDate   ____________________"),
    para(c.subject, 26, true),
    ...(c.body ? [para(c.body)] : []),
    ...c.topics.flatMap((t) => [
      para(t, 25, true),
      ...(t === "Planning"
        ? [
            para(
              "Our responsibility is to express an opinion on the financial report prepared by management under the oversight of those charged with governance. The audit does not relieve management or those charged with governance of their responsibilities.",
            ),
          ]
        : []),
      ...topicFields[t]
        .filter((k) => k !== "declaration" || p.corporations)
        .filter((k) => k !== "fees" || p.listed)
        .filter((k) => p[k])
        .map((k) => para(p[k])),
    ]),
    ...(docs.length
      ? [
          para("Internal control", 25, true),
          para(
            "Our audit was undertaken to express an opinion on the financial report. We considered controls relevant to its preparation to design appropriate audit procedures." +
              (p.controlOpinion
                ? ""
                : " We did not undertake this work to express an opinion on control effectiveness.") +
              " This communication is limited to deficiencies identified during the audit that we considered important enough to bring to your attention.",
          ),
        ]
      : []),
    ...docs.flatMap((d, i) => [
      para(
        i + 1 + ". " + d.title + (significant(d) ? " · " + d.rating : ""),
        22,
        true,
      ),
      para(d.description),
      para("Potential effects", 20, true),
      para(d.effect),
      ...(d.recommendation
        ? [para("Recommendation", 20, true), para(d.recommendation)]
        : []),
    ]),
    para("For the audit team   ____________________", 22, true),
    para(
      "Communication " + c.id + "    /    Revision " + revision,
      16,
      false,
      "536A82",
    ),
  ]);
}
