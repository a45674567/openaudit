# Offline audit workshop

The [training exercise](WORKFLOWS.md#offline-training) uses 36 fictional questions. The in-app frame has no persistent state. The standalone file offers opt-in progress for one learner after passing. It stores only a curriculum revision, three skill levels, due times and counters. Review these teaching prompts with a qualified auditor against the applicable [AUASB pronouncements](https://standards.auasb.gov.au/). Scores cannot confer professional competence or access to an engagement.

## Workshop rubric

- Begin with nine sales cut-off questions. Each incorrect or unsure response returns after other questions where possible. A third attempt includes a hint. A guided retry can show recognition at level 1. Each skill needs an independent correct response on a fresh question for level 3.
- The six-item inventory exercise has two questions per skill and gives feedback at the end. Five correct answers with at least one per skill and no critical errors pass. Ignoring conflicting evidence can fail the exercise even with five correct answers. Work through a fresh coaching item per affected skill, then take the separate receivables exercise. Failed remediation or a second failed attempt requires instructor follow-up.
- On reopening the same standalone file, due skills appear once each. New questions are scheduled one, three, seven and 21 days after successful attempts. Successful delayed answers advance up to two levels, capped at 5. Failure reduces the level by one and resets the interval to one day. Each skill has four fresh delayed questions. Exhaustion ends automated scheduling for that skill. A changed curriculum starts fresh.
- Exercises are fixed-choice. They do not score free text, validate professional judgement or implement a complete curriculum. The design brief below records longer-term goals, including review of all teaching content. No instructor has certified this material.

## Original design brief

## Boundary

Launch a separate local practice application from a synthetic case catalogue. Keep a permanent **Training · synthetic case** banner and a visible Exit and erase option. Package curated questions, hints, deterministic feedback branches and worked examples for offline use. No model or network access is required. Use a separate origin and storage namespace with no vault, file chooser, clipboard import, sync, credentials, request packs, report generation or writes to engagement history. Accept only bundled case identifiers. Never load an engagement archive or coach on one. An unexpected link, live workspace identifier or missing case signature must fail closed.

A learner can opt into saving progress locally. Persist only a random local learner ID, case and curriculum revisions, skill, level, attempted item IDs, hint counts and next review dates. Drop answer text after the turn. Erase clears practice state and leaves workbench storage untouched. No leaderboard, employer dashboard, external assessor or telemetry.

## Worked learning path

Case A is a fabricated June year end with 12 synthetic sales, two deliveries in July, a missing dispatch record and one customer dispute. The case includes invoices, dispatch slips and a deliberately incomplete extract. Each row below represents one turn. Show exactly one question, wait for a response and give a short reason before advancing. Reveal documents only as specified by the case.

| Skill and reference | Prompt | Evidence of understanding |
| --- | --- | --- |
| Risk identification · ASA 315 | Which assertion is most exposed when a June invoice is delivered in July? | Identifies cut-off and explains why transfer terms matter |
| Response · ASA 330 | Which document would you inspect next to check when control passed? | Selects relevant dispatch or acceptance evidence and explains the link |
| Population · ASA 530 | Why might the supplied sales extract be unsuitable for a cut-off sample? | Identifies incompleteness and proposes reconciliation before selection |
| Sampling · ASA 530 | What would you do about a sampled sale with no dispatch slip? | Considers alternative procedures, unresolved exceptions and implications for evaluation without silently replacing the item |
| Evidence · ASA 500 | How does a dispute change your reliance on the invoice? | Seeks independent corroboration and resolves contradictory information |
| Documentation · ASA 230 | What would a reviewer need to retrace this decision? | Links source, work performed, exception and unresolved judgement |

Begin with one unaided diagnostic per domain, delivered in separate turns. Use scenario choices with explicit rationales and an unsure option. An unrecognised explanation stays unscored for discussion with an instructor. A wrong answer gets a narrower question on the same exhibit. After two attempts offer one hint, then a worked example and a fresh item. Never add an answer to an audit file.

## Progress and review

Maintain independent risk, sampling and evidence levels. Start at 0. Record the highest level demonstrated on a fresh item. Repeating an answer or using a hint cannot promote independent performance.

| Level | Observable performance |
| --- | --- |
| 0 | Untested or no demonstrated understanding |
| 1 | Recognises a risk or evidence type after guidance |
| 2 | Applies a rule with a prompt |
| 3 | Applies it independently with a reason |
| 4 | Resolves an exception independently on a different case |
| 5 | Explains transfer to an unseen case in a delayed review |

Schedule local retrieval after 1, 3, 7 and 21 days from each successful attempt. Missed reviews appear once on next launch. A failed delayed check drops the level by one to a floor of zero and restarts the one-day interval. A changed curriculum revision requires fresh diagnostics. The learner may stop at any time.

Unlock an unhinted six-item exam on a separate fixture when each domain reaches 3. Use two items per domain, one point for a correct action with a defensible reason. Require five of six, at least one per domain and no critical errors such as inventing evidence or ignoring an unresolved exception. A failure returns the learner to the affected skills before an unseen retest. Show the rubric and remaining gaps. Issue no professional certification.

## Acceptance cases for a future implementation

1. With networking blocked, complete a diagnostic, request a hint and restart. Check one prompt at a time, no promotion for the hint and no saved answer text.
2. Advance a fake clock through missed dates and a failed delayed check. Check a single due item and the reset interval.
3. Score five correct responses with one critical error. Verify remediation, then an unseen exam without hints.
4. Attempt to enter through a live engagement link or import. Verify rejection, no network traffic and byte-identical workbench storage before and after erasure.
5. Have an auditor validate periods, terminology, judgement alternatives, feedback and critical errors using the [decision record](ENGINEERING.md). Keep disputed items disabled.
