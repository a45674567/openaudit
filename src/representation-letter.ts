import { wordDraft } from "./word.ts";
import { requestIssue, type Representations } from "./representations.ts";

// Only the requested text and addressee fields belong in the editable letter.
export async function managementLetter(
  p: Representations,
  entity: string,
  revision: string,
) {
  const problem = requestIssue(p);
  if (problem) throw Error(problem);
  return wordDraft((para) => [
    para(
      "OPENAUDIT    /    SYNTHETIC DRAFT    /    DO NOT ISSUE",
      18,
      true,
      "905020",
    ),
    para("Management representation letter", 38, true, "183A63"),
    para(entity, 28, true),
    para("Date of letter   ____________________"),
    para("To " + p.auditor),
    para("Financial report and periods covered", 22, true),
    para(
      p.periods +
        "\nPeriod ended " +
        p.periodEnd +
        "\nReporting framework   " +
        p.framework,
    ),
    para(
      "In connection with your audit, we make the following representations to the best of our knowledge and belief, having made the enquiries we consider necessary.",
    ),
    ...p.clauses.map((c, i) => para(i + 1 + ".   " + c.wording)),
    para("For and on behalf of " + entity, 22, true),
    ...p.management
      .split("\n")
      .filter((s) => s.trim())
      .flatMap((s) => [
        para(s, 22, true),
        para(
          "Signature   ____________________________________      Date   ______________",
        ),
      ]),
    para(
      "Requested return date   " + p.due + "    /    Reference " + revision,
      16,
      false,
      "536A82",
    ),
  ]);
}
