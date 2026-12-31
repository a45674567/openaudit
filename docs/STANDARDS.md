# Australian audit documentation checks

OpenAudit compares recorded facts with selected documentation requirements. The [shared checks](../src/standards.ts) run in **Completion → Australian standards checks** and in the portable validator. This is a software validation matrix for synthetic trials. It carries no AUASB endorsement, independent professional validation or opinion about an engagement.

## Interpret the result

- **Attention** indicates missing, inconsistent or outstanding documentation under the selected rules. Investigate the revision IDs and retain the original records. A hardened server requires zero attention items before it records the report date.
- **Recorded** means that the specified facts were present. Confirm the truth, quality, actual dates and sufficiency of the underlying work separately.
- **Manual** identifies a judgement or workflow outside the available automated evidence. Zero attention items can coexist with manual checks. The checklist cannot determine whether all necessary procedures have been selected.

Use the pronouncements applicable to the engagement period. The references below identify the AUASB compilations used for this mapping. They are not a mechanism for automatically determining effective dates or later amendments.

| Criteria and AUASB reference | Implemented check | What the reviewer still determines |
| --- | --- | --- |
| [ASA 230, December 2023, paragraphs 8–9](https://standards.auasb.gov.au/node/1749) | Submitted current workpapers, evidence revision status, recorded preparer and reviewer, review text and timestamps in sequence. The separate-person rule is a product control. | Actual performance and completion dates, identifying characteristics, completeness of procedures, discussions and significant judgements. Device timestamps are recording times. |
| [ASA 230, paragraphs 13–16](https://standards.auasb.gov.au/node/1749) | Assembly against the recorded target, pending and returned addenda. Filing replay also checks the original work digest, chronology, explanations for delays, review links and retention floors. | Exceptional circumstances, timeliness, applicable law, physical and electronic custody, retention and external copies. |
| [ASQM 1, January 2025, paragraph 34(f)](https://standards.auasb.gov.au/node/1914) | A listed flag in current Governance, a listed key audit matter mandate or a listed other information assessment requires independent review. An unresolved positive branch also triggers the check. | Entity status, legal or regulatory requirements, other quality risks and the firm’s policy for requiring review. Broader firm controls need their own evaluation. |
| [ASA 220, December 2023, paragraphs 32–33, 36, 40–41](https://standards.auasb.gov.au/node/1741) | Quality plan, partner clearance linked to the reviewed report and current work, and current Completion assessment. The checkpoint is OpenAudit’s way to record the assessment. | Partner involvement, appropriate supervision, independence, ethics, consultations and resolution of differences. |
| [ASQM 2, January 2025, paragraphs 18–30](https://standards.auasb.gov.au/node/1931) | Quality replay checks appointment, recorded cooling-off dates, participation conflicts, concerns, responses, selected judgements, completion date and notification. The report checks the current review when required. | Real eligibility, objectivity, competence, available time, assistants, professional scepticism and evidence supporting the conclusion. |
| [ASA 520, December 2021, paragraphs 5–7](https://standards.auasb.gov.au/node/689) | An active register requires an overall comparison, a current review and investigation when the threshold is exceeded or an inconsistency is recorded. An absent register prompts manual review. | Reliability of inputs, timing near completion, independent expectations, precision, thresholds and corroboration. |
| [ASA 402, December 2023, paragraphs 9–22](https://standards.auasb.gov.au/asa-402-apr-2022) | An active register requires review. Submission and report checks cover report type, period, complementary controls, further work and recorded limitations. | Completeness of service and subservice coverage, auditor competence, report suitability, evidence sufficiency and opinion consequences. |

## Repeatable checks

```sh
node validate.mjs --standards engagement.audit
node validate.mjs --standards --json engagement.audit > assessment.jsonl
node --test test/standards.test.ts test/hardening.test.ts test/quality.test.ts test/filing.test.ts test/procedures.test.ts
```

The validator checks archive integrity first. With `--standards`, status 1 indicates a file error or attention items. Status 2 indicates a command usage error. Status 0 leaves all professional judgement with the reviewer. JSON output is one object per path with file integrity, event count, criteria version, counts, rule identifiers, references and relevant revision IDs. Protect paths and IDs as engagement metadata. Without `--standards` the validator runs its original integrity checks.

The synthetic fixtures cover incomplete and stale reviews, identity variations, missing scope, reversed timestamps, listed-status conflicts, the clearance and completion sequence, late assembly, subsequent changes, exact-cent exceptions and service report coverage. The browser walkthrough in `test/filing.py` compares the assessment before and after completion and verifies a Python round trip. Independent validation should add external cases, version-specific applicability and a documented review by a qualified auditor.

## Reporting period documentation

Criteria 0.52.0 adds `methodology-period` when current risks use a firm edition. This is a firm policy check supporting assessment of resources under ASQM 1 and ASA 220. The file format, exact label and review workflow are OpenAudit design choices. The software cannot determine which pronouncements apply.

- **Attention** covers inconsistent reporting dates across active plans or a dated plan without review of its current revision. Retirement requires its own approval. Independent offline plans remain readable during reconciliation.
- **Manual** identifies undated legacy plans once there are no outstanding dated-plan issues. Check those files separately.
- **Recorded** means all active firm plans use consistent dates, contain an applicability note and have a reviewed current revision. Verify the actual references, effective dates, amendments, early adoption, firm authorisation and sufficiency of the response.

## Methodology review exercise

Use the [synthetic revenue editions](WORKFLOWS.md#051--firm-methodology-editions) for a professional walkthrough. Record the reviewer, engagement period, applicable AUASB compilations, edition revision, expected procedure, observed result, unresolved questions and remediation owner. This is an assessment protocol. The software does not decide compliance.

| Review question | Evidence to inspect | Professional judgement still required |
| --- | --- | --- |
| Is the edition authorised for the period? | Firm approval, change history, conflicts, file digest and withdrawal notices | Evaluate the firm's approval process and the suitability of the resource under ASQM 1 and ASA 220. |
| Does the assessment address premature revenue recognition? | Contract acceptance terms, variable consideration answer, fraud selection, rationale and exclusions | Evaluate fraud considerations under ASA 240 and the identified assertions and risks under ASA 315. A cleared checkbox cannot establish absence of fraud risk. |
| Do the responses address the risk? | Trace acceptance to posting dates, examine later returns and inspect the manual reversal procedure. Compare both editions. | Evaluate nature, timing, extent, contradictory evidence and additional work under ASA 330 and ASA 500. |
| Can a reviewer reconstruct the decisions? | Compare retained rule text, revision IDs, exclusion reasons, review scope and workpaper links after offline restoration. | Evaluate documentation sufficiency under ASA 230. Separately assess actual identity, competence and objectivity. |

Document findings and obtain appropriate independent review of corrections. Passing the exercise alone does not authorise client data.

## Disclosure prompts

AU-1 is the first OpenAudit edition of these training prompts. The workpaper supports an auditor's review of presentation and disclosure. It has no effect on the versioned AUASB documentation criteria. The references below guide the fictional exercise. Select the applicable law, edition, transitional provisions and any early adoption independently.

| Source | Use in the exercise |
| --- | --- |
| [AASB 1053, differential reporting](https://standards.aasb.gov.au/node/2515) | Assess the reporting tier, public accountability, financial reporting obligations and election before selecting the simplified disclosure company profile. |
| [AASB 1060, March 2024 compilation details for periods beginning in 2025](https://standards.aasb.gov.au/node/3886) and [Tier 2 disclosures](https://standards.aasb.gov.au/node/3880) | The inventory exercise starts on 1 July 2025. Selected references include the statement set (25), cash (86–89), audit fees and credits (98–103), loan breaches (118), supplier finance (119A onwards), inventories (123–124), authorisation and subsequent events (186–187) and certain capital transfers (233–235). Determine scope separately for each prompt. |
| [AASB 1060, August 2025 compilation](https://standards.aasb.gov.au/aasb-1060-aug-2025) | Its stated application begins with annual periods starting on or after 1 January 2026. Check the start of the period and subsequent amendments before using a reference. |
| [ACNC annual reporting](https://www.acnc.gov.au/for-charities/manage-your-charity/obligations-acnc/reporting-annually-acnc), [related parties](https://www.acnc.gov.au/for-charities/manage-your-charity/obligations-acnc/reporting-annually-acnc/related-party-transactions) and [key management remuneration](https://www.acnc.gov.au/for-charities/manage-your-charity/obligations-acnc/reporting-annually-acnc/key-management-personnel-remuneration) | Assess the charity's size, status, reporting basis and exceptions. Distinguish the annual information statement from the financial report. |
| [NSW incorporated associations](https://www.nsw.gov.au/business-and-economy/incorporated-associations/running-an-incorporated-association/financial-reporting-requirements) | Example for NSW only. Verify the jurisdiction, reporting tier, governing rules, overlapping charity registration and any conditions on relief. For another jurisdiction consult its own regulator. |

No reporting standard text is bundled. The prompts are selective, locally authored questions. The software records a decision and checks references and internal consistency. It cannot establish eligibility, legal sufficiency, completeness, materiality or fair presentation.

## Group translation exercise

The preparation is a synthetic arithmetic exercise. It does not extend the versioned AUASB criteria. Check the applicable compilations for the period and independently assess the reporting entity, functional currencies, consolidation scope, reporting dates and policies.

- [AASB 10, Appendix B, paragraph B86](https://standards.aasb.gov.au/aasb-10-nov-2024) provides the consolidation context. The example tests only the declared receivable and payable against their elimination. Investigate other balances, transactions, income, expenses, cash flows and unrealised results separately.
- [AASB 121, paragraphs 39–41 and 45](https://standards.aasb.gov.au/node/3902) informs the currency exercise. Check rate sources and dates, whether any averages reasonably approximate transaction-date rates, and the treatment of monetary items and their exchange differences. A mechanically balanced reserve does not demonstrate appropriate classification. Determine profit or loss, other comprehensive income and tax consequences independently.

The reserve schedule explains arithmetic movements under the supplied rates. It cannot certify that eliminations are complete or that a closing balance, historical basis or average is appropriate.

## Comparative group statement exercise

Extend the [group translation exercise](#group-translation-exercise) by checking each comparative statement column against the group trial and supporting schedules. Reperform the translation reserve movement, reconcile opening balances, and separately assess operating, investing, financing and exchange classifications. Inspect source evidence for the reporting perimeter and flow adjustments. Review the circumstances in which exchange differences belong in other comprehensive income before using this simplified assumption.

The exercise assumes full aggregation, no ownership changes or reserve recycling and no non-controlling interest allocation. It omits complete financial statement notes and statutory presentation decisions. Arithmetic agreement alone cannot establish compliance with Australian reporting requirements or sufficiency of audit evidence. No AUASB coverage or report approval is granted by the preparation.

## Component team exercise

For the ASA 600 workflow, independently assess group scope, access to relevant personnel and records, component auditor competence, direction and supervision, and the sufficiency of evidence obtained. Inspect the actual assignment and period before relying on instructions. Reconcile returned figures to the reviewed component file and independently assess any work outstanding or changes since receipt. Software access and a reviewed reconciliation do not establish compliance or grant an audit conclusion.

## ASA 600 component reassessment

For synthetic group trials, the firm server compares the saved balance, review, source and rows to the linked component file. A reassessment draft makes the original approval historical and requires the auditor to revisit the group and dependent report. The Excel history identifies affected sources. Reperform the [reassessment exercise](WORKFLOWS.md#059--component-reassessment) after upgrades. This narrow consistency check cannot assess component auditor competence, sufficiency of direction and supervision, unrecorded changes or the appropriateness of audit evidence. Group auditors remain responsible for those judgements and subsequent information.
