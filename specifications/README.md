# OpenAudit portable formats 1.21 and 2.0

Project specification, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). A stored (uncompressed) ZIP of at most 200 MB with manifest.json, audit-trail.jsonl and, where present, evidence/originals/{document UUID}.pdf and financials/{ledger event UUID}.parquet. The manifest contains version "1.0", "1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10", "1.11", "1.12", "1.13", "1.14", "1.15", "1.16", "1.17", "1.18", "1.19" "1.20", "1.21" or "2.0", engagement UUID and files mapping relative paths to lowercase SHA-256 hex. Fingerprints detect accidental changes and do not authenticate authors. The event log is UTF-8, one event per line. PDF events contain empty data strings on disk. Restore attaches base64 bytes after fingerprint verification. No embedded database is required.

See event.schema.json for payloads. Amounts are integer cents and batch totals decimal strings of cents. Region x, y, w, h are normalised to the rendered page, origin top left, pages start at one. Decision links point to document target IDs. Concurrent revisions are those whose event IDs are not listed as parents on later decisions for that target. A resolution lists all conflicting parents. Reviews point to specific event IDs. Neither timestamps nor array order resolve conflicts.

The server accepts POST /api/sync with bearer authentication and JSON containing eng, cursor (initially zero) and events (up to 256). It returns events, cursor and more. Apply all events durably before advancing the cursor. Retry the same event ID after an interruption. Server change cursors are local to a database and excluded from portable files.

Readers import versions 0.1, 0.2, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 1.14, 1.15, 1.16, 1.17, 1.18, 1.19, 1.20, 1.21 and 2.0. Compatibility export writes 1.21 for contract work, otherwise 1.20 for service or analytical procedure history or service reports, otherwise 1.19 for annual report assessments or PDFs, otherwise 1.18 for key audit matter assessments, otherwise 1.17 for governance history or retained communication PDFs, otherwise 1.16 for claims history or counsel responses, otherwise 1.15 for laws and regulations history, otherwise 1.14 for written representations or response PDFs, otherwise 1.13 for related party history, otherwise 1.12 for group audit history, otherwise 1.11 for filing history, otherwise 1.10 for quality history, otherwise 1.9 for estimate history, otherwise 1.8 for reporting history, otherwise 1.7 for finalisation history, otherwise 1.6 for any confirmation history or confirmation PDFs, otherwise 1.5 for any misstatement register history, otherwise 1.4 for schedules, 1.3 for risks, 1.2 for evaluations, 1.1 for trial balances or 1.0 for other engagements. Export original snapshots before migration. This is a project specification, with no external standards endorsement.

## Archive handling in 0.25

The app checks the stored ZIP directory and local headers before decoding records. Use a single classic ZIP with unique, matching ASCII paths of at most 256 bytes. Compression, encryption within the ZIP, ZIP64, overlapping entries and unsafe paths are unsupported. Encode text as UTF-8. Use the separate encrypted backup feature for protected transport. The archive format version is unchanged. The optional [standards checks](../docs/STANDARDS.md) run after structural validation and leave the engagement file unchanged.

## Version 1.x indexes

For each event kind present, include one UTF-8 JSON array of its event IDs in audit-trail order at the path below. Include each index fingerprint in the manifest. The event log remains authoritative. Readers reject missing or inconsistent indexes, duplicate event IDs, broken parents, cycles and unsupported format versions. Leave original files unchanged. To extend a record, store JSON values under reverse-domain keys within its optional top-level `extensions` object. Readers preserve these across round trips. Other unrecognised fields are outside the extension contract.

| Event | Index |
|---|---|
| eng | engagement.json |
| plan | planning/strategy.json |
| threshold | planning/materiality.json |
| risk (1.3) | planning/risks.json |
| batch | financials/imports.json |
| ledger | financials/ledgers.json |
| balance (1.1) | financials/trial-balances.json |
| lead (1.4) | financials/lead-schedules.json |
| register (1.5) | financials/misstatements.json |
| letter (1.6) | confirmations/requests.json |
| confirmation (1.6) | confirmations/outcomes.json |
| row | financials/transactions.json |
| doc | evidence/index.json |
| decision | evidence/decisions.json |
| paper | workpapers/index.json |
| services (1.20) | planning/services.json |
| procedures (1.20) | workpapers/analytical-procedures.json |
| governance (1.17) | reporting/governance.json |
| claims (1.16) | workpapers/claims.json |
| laws (1.15) | planning/laws.json |
| representations (1.14) | reporting/representations.json |
| related (1.13) | planning/related-parties.json |
| group (1.12) | group/audit.json |
| filing (1.11) | archive/filing.json |
| quality (1.10) | reviews/quality.json |
| review | reviews/approvals.json |
| note | reviews/comments.json |
| resolution | reviews/resolutions.json |
| sample | sampling/index.json |
| evaluation (1.2) | sampling/evaluations.json |
| closing (1.7) | reporting/finalisation.json |
| estimate (1.9) | workpapers/estimates.json |
| report (1.8) | reporting/drafts.json |
| checkpoint | reporting/assessments.json |

Use `python specifications/portable.py --write example.audit` to create a minimal example. Run `python specifications/portable.py engagement.audit --write migrated.audit` to verify hashes and rewrite an archive without Node or OpenAudit. The Python implementation performs structural checks. Run `node validate.mjs migrated.audit` for schema and reference checks. The ZIP writer is limited to 200 MB total, 20 MB per embedded document or ledger. This profile does not target large ZIP64 archives.

## Service organisations and analytical procedures in 1.20

The optional `services` and `procedures` registers each have one target per engagement. XOR the first hexadecimal digit of the engagement UUID with 11 and 12 respectively, preserving the remainder. Each event stores the complete register. All item IDs within a revision must be distinct. A merge lists its parents and records a nonblank `resolution`. Submitted registers require a workpaper event UUID in `paper`. Review applies to a specific submitted revision and requires a separate reviewer and scope. Changes to sources or competing heads invalidate reliance. Optional report fields `services` and `procedures` are event UUIDs of the respective submitted revisions. Their period ends and report dates must agree with the submitted report.

A provider’s optional `doc` points to a PDF event UUID with an exclusive `servicePages` count. Store its bytes under the document target UUID. Only Type 2 permits report-based operating effectiveness reliance. Record the testing period, any gaps and additional evidence. Insufficient evidence requires the linked submitted report to identify an evidence limitation.

The comparison strings `expected`, `actual` and `limit` are decimal AUD with at most two decimal places. Convert each to integer cents before subtracting. Recalculate the difference as actual minus expected. Require investigation if its absolute value exceeds the non-negative limit or `inconsistent` is true. Submitted comparisons include at least one overall review. Retain these registers, report references and PDFs even when superseded. Their presence requires 1.20.

## Annual report reviews in 1.19

The optional `otherInformation` object lives on a `report` event in `reporting/drafts.json`. Any revision containing the object, including a superseded draft, requires 1.19. A `doc` event with positive `annualPages` also requires 1.19. This role excludes portal submissions and other specialised evidence roles. Document `doc` references the attachment event ID. Its target identifies the original PDF under `evidence/originals/`. A retained external `reference` contains no file bytes.

Each document and comparison has a UUID unique within its respective collection across the assessment. A null `received` means the final version was expected after the report date. A submitted assessment requires a written representation request, owner and later due date for such a document. A received document requires the final version or reference, procedures and a conclusion. PDF page references start at one.

Comparison `line` is a compact JSON string encoding an array of the statement name, line label and boolean total flag in that order. Use the statement lines derived from the exact report revision. The `period` is `current` or `prior`. Parse the signed decimal AUD `amount` as integer cents, then subtract the derived financial statement cents. Each non-zero difference requires a reason and a document conclusion addressing the difference. Differences and generated reporting paragraphs are derived values.

The report review and conflict rules remain unchanged. A quality judgement can identify the same reviewed report when it contains either `kam` or `otherInformation`. Subsequent work uses an existing filing addendum linked to the frozen report with the document title and UUID in its reason. Preserve the original report and assessment. The Python reader checks selected structural rules. Use the Node validator for the complete comparison and reporting checks.

## Key audit matters in 1.18

The optional `kam` object belongs to a `report` revision in `reporting/drafts.json`. Its presence anywhere in report history requires 1.18. Earlier reports remain valid. Keep the existing target, parent and review semantics. A quality review judgement may reference a reviewed report containing `kam` only when the review also identifies that same report revision.

The assessment records the mandate, basis, risks, judgements, events, candidates and final determination. Each candidate has a unique UUID within the revision. Its `source` and the assessment’s `notice` identify delivered governance communication UUIDs within the exact register event selected by `governanceRevision`. These nested UUIDs are distinct from document and register event IDs. Management entries cannot serve as sources. The final communication must be no earlier than the selected source communications and no later than the proposed report date.

Each assessed candidate records the auditor’s attention, outcome and reasoning. Only `Describe in report` projects the title, relevant disclosure, significance and audit response into the draft. When `noDisclosure` is true, `disclosure` holds an internal reason. Omission reasons, unselected matters and communication records remain internal. An exceptional omission requires `Not disclosed` and a reason. Cross-references to modified opinions and material uncertainty sections are derived from the report. A disclaimer suppresses the section unless the mandate is `Law or regulation`. Use the Node validator for the full checks.

## Governance communications in 1.17

Each `governance` event holds a complete register revision. Derive its target by applying XOR 10 (hexadecimal A) to the first hexadecimal digit of the engagement UUID, keeping the other digits unchanged. Index all revision event IDs in log order. A merge references the competing heads as parents and documents their resolution.

Deficiencies and communications each have UUIDs unique within their list. Communication `items` are distinct references to deficiency UUIDs in the same revision. Only governance communications can select `topics`. Management entries may include only deficiencies marked `Communicate`. A significant combination uses the same non-empty group on at least two items. The action stage is separate from communication status. Only verified actions and documented risk acceptances count as closed.

Written entries retain a file reference in `copy`, a document event ID in `doc`, or both. A retained communication PDF uses a positive `communicationPages` count on a `doc` event. This role excludes portal submissions, confirmations, representations and counsel responses. The PDF path uses the document target. The presence of such a PDF requires 1.17 even without a register. Generated Word drafts are outside the archive.

Submission requires delivery records, an assessment of the two-way exchange and a workpaper revision in `paper`. Significant deficiencies require written notice to governance and, unless inappropriate, management. Review depends on the current independent approval of the linked workpaper. A submitted report’s optional `governanceRevision` identifies the exact submitted register event with matching period and report dates. The existing `governance` narrative remains separate. Changes or competing revisions trigger reassessment. Use the Node validator for full event checks in addition to the independent Python reader.

## Litigation and claims in 1.16

Each `claims` event stores a complete register revision. Derive its target by applying XOR 9 to the first hexadecimal digit of the engagement UUID, keeping all remaining digits unchanged. Keep every revision ID in the index in event order. Merges cite all competing heads and explain the resolution.

The register identifies the period, report date, completeness procedures, risk assessment, counsel strategy, subsequent enquiries and conclusion. Each matter and each enquiry has a UUID unique within its list. Enquiry `items` are unique references to matter UUIDs in the same revision. Empty lists indicate general enquiries. Claimed amounts and provisions are non-negative decimal AUD strings with at most 15 whole digits and two fractional digits. An empty string indicates no recorded amount. Only recognised provisions contribute to the total, using integer cents. A submitted provision must be positive.

A response PDF is a `doc` event with a positive `claimPages` count. This field requires 1.16 even without register history. Portal, confirmation and written representation documents cannot serve as counsel responses. Each reply references the document event ID through `doc` and a one-based page. The original PDF path uses the document target. Word enquiries are derived from saved revisions and are excluded from the event log.

Submission requires resolved enquiries, evaluation of evidence, a subsequent enquiry of management and a workpaper revision. The optional `letter` must identify a submitted representation revision containing an ASA 502 clause with matching dates. Review depends on the current independent approvals of the linked sources. A submitted report referencing the register through `claims` must agree on dates and any linked letter. Insufficient evidence triggers opinion checks. A changed source or competing register reopens dependent assessments. The Python reader checks structure and selected invariants. Use the Node validator for full event validation.

## Laws and regulations in 1.15

A `laws` event records the complete register for a revision. XOR the first hexadecimal digit of the engagement UUID with 7 to derive its target. All other digits stay unchanged. The index contains every register event ID in log order. Merges cite competing parents and explain the reconciliation in `resolution`.

Each obligation has a unique UUID, category, provision, exposure and evidence. A submitted matter must reference one of these UUIDs through `obligation`. It records discovery, ownership, investigation, effects, management and governance discussions, escalation, legal advice considerations, external reporting decisions and audit implications. An open investigation prevents submission. Communication and reporting dates apply to actions taken and fall between discovery and the proposed report date, inclusive. An empty matters array is permitted with an overall conclusion.

The submitted register references an independently reviewed workpaper revision through `paper`. The optional `letter` identifies a representation revision containing an additional ASA 250 clause covering the same period and report date. A submitted report referencing the register through `laws` must agree on the dates and any linked letter. Inadequately reflected material effects and potentially material limitations imposed by management or governance trigger opinion checks. The report must reference the exact current reviewed register for completion. Changes to linked sources and competing revisions require reassessment.

The Python reader checks structural references and selected reporting constraints. Use the Node validator for full event validation. Review and completion status are derived from the event history.

## Written representations in 1.14

The engagement has one `representations` revision graph. XOR the first hexadecimal digit of the engagement UUID with 5 to derive the target. Each revision stores the proposed dates, periods, framework, signers, auditor, dispatch history, `clauses`, response `sources`, evaluation, integrity assessment and supporting `paper` event ID. A merge cites every competing head and explains the resolution. The editable Word letter is derived from a revision. It is never a substitute for response evidence.

Keep the first three clause references in order as `ASA 580.10`, `ASA 580.11(a)` and `ASA 580.11(b)`. A clause with evidence names a source by document event ID and a one-based page within `representationPages`. This document field designates a representation PDF and requires 1.14 even without a register. Document targets identify the original PDF files. Each source records form, signature and receipt dates, signers and the basis for reliance. A qualifying statutory public statement can cover only core items. Signed dates must be on or after period end and no later than receipt. Receipt must be no later than the proposed report date.

A submitted revision cannot retain pending or inconsistent items. Each provided or unreliable item needs a source. A missing item has no source. Exceptions require follow-up. Review depends on a current, independently approved workpaper revision. A report links the reviewed revision through `representations` and must match the period end, report date and framework on submission. Missing core representations or the specific integrity conclusion that makes them unreliable require a Disclaimer opinion. Conflicts and changes to reviewed sources reopen dependent work. The Python reader checks structure and selected invariants. Use the application or Node validator for the full event validation rules.

## Related parties in 1.13

One versioned `related` stream uses the engagement UUID with its first hexadecimal digit XOR 3. A revision contains parties, transaction tests, assessments, supporting references and the sorted unique event IDs of the Workbench listing population. A party has a stable UUID and a `via` link to a parent party, or null for the audited entity. Reject cycles, duplicate IDs and missing references. Record a reconciliation rationale when merging branches.

Match supplier names to party names and aliases after Unicode NFKC normalisation, lowercasing, replacing runs of non-letter and non-number characters with one space, and trimming. A submitted revision must resolve every matching (party ID, listing event ID) pair. Test other pairs as needed. A test with a row reference derives its date, invoice, supplier and signed integer AUD cents from that original row. A test without a row stores a source, date and signed decimal AUD string with up to two fractional digits. Convert to integer cents before summing. Count a confirmed listing row only once across multiple parties. Gross uses absolute amounts, net uses signed amounts.

Workpaper and significant risk links reference exact submitted event revisions. Recompute match coverage and check source kinds on import. Reporting uses the optional `related` UUID to identify the assessed register revision. For current reliance require one independently reviewed head, the complete current listing population and current reviewed linked sources. Prior reports retain their historical references. Use the Node validator for semantic validation beyond the Python reader’s structural checks.

## Group audit history in 1.12

Use one versioned `group` stream per engagement. Compute its target by XOR of the first hexadecimal digit of the engagement UUID with 6. Each revision contains its entire component list and optional journal. Concurrent heads require explicit resolution with all parent IDs and a nonblank rationale. The reviewed state depends on one submitted head, an independent review of that exact revision and current approved source revisions. Changes to underlying risk or evidence references invalidate dependent workpapers.

The group `threshold`, `balance` and component `paper` fields store event IDs. Component codes are unique uppercase identifiers. Monetary strings are integer AUD cents. Source fingerprints cover original file bytes. The original spreadsheets are held separately. Components and each named journal must balance individually at opening and closing. Match the union of account codes, distinguishing missing rows from zero. Recompute signed components plus adjustments less consolidated balances in both periods. Submission requires no differences and complete coordination, testing and review records. Component performance materiality is strictly below group performance materiality. The component reporting threshold cannot exceed the group clearly trivial amount.

An optional report `group` field pins a submitted revision with the same balance event ID. Once group work exists, current reporting requires the reviewed group revision and all component returns by the proposed report date. Older reports remain in history. All other indexes, including filing and quality records, retain their earlier paths. The Python reader checks structure and links. Use the Node validator for the full arithmetic and semantic checks.

## Filing history in 1.11

The optional `filing` stream freezes an engagement. Store the event IDs in `archive/filing.json` in audit-trail order. Reconstruct the single chain using payload.previous, starting at null. Each entry targets the engagement ID and has no revision parents. The Report entry uses the engagement UUID with its first hexadecimal digit XOR 1, rendered in lowercase, as its event ID. This ID is reserved for the write barrier. Reject forks, missing predecessors, cycles and decreasing business dates. Preserve both the entered action date and the actual entry timestamp.

- Report references a reviewed report, its cleared partner decision and a current Completion checkpoint. Keep all non-filing records, including older revisions and checkpoints. Exclude filing entries from the original readiness, quality and checkpoint bases.
- Assembly can occur once. Record administrative checks, custody and any late explanation. It requires no outstanding addendum or return.
- Addendum references an original event or prior addition. Exceptional work carries separate procedure, evidence, conclusion and report impact fields. Review references the pending entry and must be by a different person. A returned entry requires a new Addendum with the same source and type, referring to that Review.
- Retention extends the minimum period or toggles a hold with reasons. Never reduce the date. Only the original partner may administer the lock and retention.

For Report, payload.digest is the SHA-256 of the non-filing event array sorted lexically by event ID. Use schema-parsed values and empty strings in PDF and ledger data fields. Their content hashes remain in place. For later entries hash the complete preceding filing event, including its own digest. Serialise recursively using ECMAScript JSON.stringify with object keys inserted in ascending UTF-16 order, arrays in original order and no whitespace. ECMAScript integer index keys retain numeric enumeration order. Hash UTF-8 bytes and encode lowercase hexadecimal. The current fingerprint is the digest of the latest filing event. Store it independently to detect truncation or replacement. The Python reader checks structure, links and ZIP hashes. Use the Node validator for the full filing, digest, retention and readiness checks.

## Engagement quality in 1.10

The `quality` event payload has a `record` with stage Plan, Review, Response or Clearance. Use one versioned stream per engagement. Its target is the engagement UUID with the first hexadecimal digit XOR 2 and all other characters unchanged. Retain original event timestamps and procedure dates separately. The Plan author is the engagement partner. A replacement plan names all competing heads as parents and documents the reason. Other actions have one parent and reference their exact Plan event by ID.

Review contains an outcome, procedure notes, communications and judgement evaluations. Each evaluation names a reviewed source revision. Only the appointed independent reviewer may record an evaluation. Concerns raised requires a partner Response followed by reviewer evaluation. Withdrawal requires replacement. The appointment and subsequent procedure dates are chronological. Completion requires the reviewed report and must occur on or before its proposed date. An impaired reviewer may record withdrawal.

Review and Clearance carry `basis`, the sorted unique IDs of all engagement events except quality, checkpoint and filing events. Preserve this historical set when new work arrives. Clearance is recorded by the partner against a reviewed report on its proposed date. Where review is required, the immediate parent must be a completed Review with the same report ID and work basis. A partner response, a routine approval or an ordinary checkpoint cannot replace it. A later conflict, change of work or failed prerequisite prevents current clearance. Checkpoints in turn include the quality stream in their basis. Quality does not sign or issue an audit report.

## Accounting estimates in 1.9

Each `estimate` has its own stable UUID target. A revision records a single measurement with a signed AUD amount in integer cents (up to 38 digits), a measurement date, management inputs, risk assessment and optional fair value classification. Drafts allow null numeric inputs. On submission, link the exact submitted `paper` revision and record the independent support, uncertainty, disclosures, retrospective assessment, bias assessment, conclusion and reporting response. Retirement replaces the link with null and requires a reason. Keep prior revisions. Both submission and retirement require a separate review with scope. Superseded workpapers or invalid underlying evidence prevent reliance.

Use only the inputs for the chosen approach. A Point uses `point`. A Range uses inclusive `lower` and `upper`. Discounted cash flow uses 1–50 year-end `flows` beginning in year 1 and integer basis points for annual `rate` and positive `shift`. Evaluate at rate minus shift, rate and rate plus shift, each between 0 and 10000 inclusive. For each rate b sum flow[t] × (10000 / (10000 + b))^t exactly, then round once to the nearest cent, ties away from zero. Only the base present value is the point estimate.

Subtract the independent point or nearest in-range amount from `recorded`. A paired `prior` and `outcome` yield prior minus outcome. Equal nonzero signs mark repeated direction. Neither calculation determines bias or posts adjustments. All computed figures are derived from the revision.

The optional `estimates` array on a report contains unique submitted estimate revision IDs in ascending string order, one per target, including reviewed retirements. Omit it for an empty set. Historical links survive later edits. A current report requires an exact match to all reviewed heads, with no outstanding draft, stale link or conflict.

## Comparative statements and reports in 1.8

One versioned `report` stream combines caption classifications, supplemental cash and equity movements, disclosure checks and proposed report wording. The target is the engagement UUID with its first hexadecimal digit XOR 4, rendered in lower case. Preserve all remaining characters. This distinguishes the stream from finalisation and allows independent first drafts to converge. Competing heads require a new revision referencing every conflicting parent.

A submitted report pins `lead` and `balance` event IDs. The lead must be submitted, active and tied to that balance. Map every caption exactly once using the same classification for both periods. Optional `register` and `closing` IDs pin submitted revisions. The application checks current reviews and requires reassessment if a started register, finalisation or selected schedule no longer matches. A submitted report requires an independent review of the exact revision to pass the completion check.

Amounts are signed integer-cent strings up to 38 digits. Null values are incomplete draft inputs. Apply corrected journal lines to current figures only, using the selected balance ID. Aggregate by caption. Keep asset and expense signs and reverse signs for credit-positive sections. Profit equals revenue less expenses. Add other comprehensive income and carry the resulting total to pre-closing equity. In each period, assets must equal liabilities plus closing equity. Opening equity plus comprehensive income and net owner transactions must equal closing equity. Opening cash plus operating, investing, financing and exchange movements must equal closing cash. Current openings are the corresponding comparative closings. A difference between linked forecast opening cash and adjusted closing cash requires an explanation.

The eight disclosure topics use schema order and require documented findings. The reporter selects a principal matter, extent where relevant, proposed opinion and wording. Dates agree with linked finalisation. The application checks the opinion against the selected matter and evaluates any material uncertainty section separately. HTML and workbook drafts are derived outputs and cannot serve as signed reports. The Python tool verifies the archive structure and links. Use the Node validator to apply the full semantic checks.

## Finalisation in 1.7

One versioned `closing` stream combines the going concern assessment, monthly forecast, subsequent events register and reporting implications. Its target is the engagement UUID with the high bit of the first hexadecimal digit flipped (XOR 8, lower-case result). Preserve all other digits. This keeps independent first drafts on the same target. Resolve competing heads with a new revision referencing all of them.

Dates use ISO calendar dates. When submitted, period end, approval, report and issue if supplied must be chronological. Procedures cover at least the report date. The selected horizon extends beyond the report date. Each matter has its own stable UUID. Discovery follows period end and cannot precede occurrence. Dates on the report or issue date are labelled separately because ordering within a day is unknown. After-report discoveries require follow-up. Submitted matters require treatment, action and resolution.

`opening` is a signed decimal string of integer AUD cents. Each monthly `receipts` and `payments` amount is a non-negative decimal string of cents, up to 38 digits. Include consecutive YYYY-MM months from the month after period end through at least the assessment horizon, at most 60 rows. `drop` and `rise` are integer basis points from 0 to 10000. At least one must be positive for submission. Start each scenario at opening cash. Each month add receipts and subtract payments. For stress, multiply receipts by (10000 − drop) and payments by (10000 + rise). Divide each product by 10000 and round each to the nearest cent, ties up, before accumulating. Minima and first negative positions include opening cash. Derived figures are recomputed on read.

`forecastPaper` and `eventsPaper` pin submitted workpaper event IDs. Both links are required on submission. Approval identifies the exact finalisation revision and requires a different reviewer. A conflict, change to a linked revision, invalid workpaper evidence or missing approval prevents reviewed status. An assessment is optional in older workflows. Once started, it participates in completion.

## External confirmations in 1.6

An immutable `letter` fixes the account side, party, recipient and return addresses, balance date, due date, book balance, request type and auditor rationale. Negative requests require a documented basis and cannot require a positive reply. Request PDFs are derived outputs. The event log retains the terms, not proof of delivery.

Each versioned `confirmation` targets the letter **event ID**. Its parents are earlier outcomes for the same letter. Dispatch and receipt dates are ISO calendar dates. Book, confirmed and reconciling amounts are canonical signed decimal strings of up to 38 digits in AUD cents. Normal balances on both sides are positive. Only direct replies may contain confirmed amounts and reconciling items. For submission, confirmed minus book must equal the sum of signed reconciling amounts exactly. Unknown amounts are null.

Evidence links pin a `doc` event ID and a one-based page up to its declared `confirmationPages`. Assign each page one role. Direct replies require written response evidence with no client request tag. Alternative procedures require an Alternative page. A document may retain a client portal `request` tag. Importers cannot establish authenticity from document metadata. An optional `paper` pins a submitted workpaper event ID.

No outcome means prepared. Competing heads require explicit resolution. Review targets the letter event ID and identifies the exact submitted outcome revision. A changed or invalid linked workpaper requires reassessment. Only reviewed outcomes and reviewed withdrawals clear this completion check. Non-response and withdrawal never imply agreement.

## Misstatement registers in 1.5

A `register` event targets the immutable engagement creation event ID. Each revision represents the entire engagement register. Persist a stable UUID per item. The optional `paper` and `balance` are exact submitted workpaper and trial balance event IDs. The `threshold` field references the materiality event ID. Send those sources before the register and its review afterwards. Reconcile concurrent registers explicitly, listing every parent.

Amounts and journal lines are decimal strings of integer cents. The item amount uses the engagement’s signed difference convention. A non-zero linked workpaper amount must match. Reference each paper once. A zero amount is permitted only for a disclosure. Journal debits are positive, credits negative. Each journal must use distinct account codes from its comparison with non-zero lines, net to zero and have debit total equal to the absolute item amount. A register allows 500 items and 5,000 lines in total, up to 100 lines per journal.

Only corrected journals change the corresponding trial balance. Sum signed journal lines for each account and add to its original closing amount. Derive adjusted captions and variances using the current reviewed mapping for that exact trial balance. Entries already reflected in the comparison, proposed and uncorrected items have no further effect. Keep source amounts intact and derive all adjusted values when reading. Suppress adjusted output for conflicts, stale links, drafts and sources awaiting review.

Draft registers allow proposed items. Submission requires materiality, a basis and response for every item, resolution of proposals, communications, qualitative considerations and an overall conclusion. Outstanding net sums signed proposed and uncorrected amounts. Gross sums their absolute amounts. Compare absolute individual amounts and aggregate gross against overall and performance levels inclusively. Once reviewed, these register totals replace legacy workpaper totals. Superseded references and newly unrepresented non-zero workpaper amounts invalidate the evaluation. Approval binds only to one exact register revision and requires review scope and a different reviewer.

## Lead schedules in 1.4

A `lead` event targets the immutable ledger event’s **target UUID**. This gives offline replicas the same schedule identity. The payload’s `ledger` is the ledger event **ID**, also the target of the trial balance. The `balance` field is the exact trial balance revision ID. Send these sources and any linked workpapers before schedules, then reviews. Concurrent heads require explicit reconciliation with all competing IDs as parents.

Each account in the referenced trial balance has exactly one line containing its code, trimmed caption and signed comparative `prior` in integer cents as a decimal string. Derive current amounts from trial balance closing values. Group by exact caption and sum each period separately. A missing comparative in a draft makes the corresponding total and movement unavailable. A submission requires both net controls to be zero, a source description, all captions and comparatives, an explicit positive threshold in cents and a conclusion.

Movement equals current less prior. Divide by the absolute prior and multiply by 10,000 for basis points, rounding half away from zero. A zero denominator has no percentage. Compare the absolute movement in cents against the inclusive threshold at both account and caption level. Each affected caption needs an explanation in `notes` even when flagged accounts offset. Notes may reference submitted workpaper revision IDs in `papers`. Follow each paper’s assertion and optional programme link to its risk.

Drafts set `ready` to false. A submitted schedule counts toward completion only after separate review of the schedule and current supporting records. Superseded or conflicting dependencies require reassessment. A non-empty `retirement` records withdrawal with a reason and requires independent review. Preserve historical mappings and links.

## Risk assessments and programme links in 1.3

Each `risk` target identifies one assessment. Each revision contains its complete set of assertions and procedures. Keep the same step UUID when revising a procedure. Step IDs must be unique within a revision. Each step must reference a selected assertion. Use a separate risk with the sole assertion and method `Overall response` for financial report level work.

Drafts may be incomplete. Submission sets `ready` to true and requires an assessment description, owner, rationale, controls and at least one assigned, timed procedure for each selected assertion. A non-empty `retirement` gives the reason for withdrawing the risk and requires submission. Reconcile competing revisions by listing all their event IDs as parents.

A linked paper stores three UUIDs in `response`. The `risk` field is the risk target, `revision` is the exact risk event ID and `step` is the procedure ID in that revision. That revision must be submitted and have no retirement reason. The paper's risk description, assessment, assertion and procedure must match the referenced data. Omit `response` for standalone workpapers. Synchronise risk revisions before dependent papers and reviews after their subjects.

Reviews require a submitted revision, review scope and a different reviewer. A superseded reference remains valid history. Only a unique current assessment with current links and reviewed workpapers for every procedure counts as covered. Review the assessment or its retirement separately. Revisions never inherit approvals.

## Sample evaluations in 1.2

An evaluation targets a sample **event ID**. Its members are the original population row **event IDs**. The sample selection itself references row **target IDs**. Replay the original population against the stored method, seed, size, SHA-256 fingerprint and ordered selections before accepting an evaluation. Submit the source, rows and testing decisions to the server before the evaluation. Submit any approval in a subsequent request.

Each distinct selected item has one test with its row target ID, audited amount in signed integer cents, finding and decision revision ID. Drafts permit incomplete tests. A submitted evaluation requires all decisions, audited amounts, explanations for differences and non-matches, positive tolerable misstatement, sampling risk assessment and conclusion. A retirement has a reason in conclusion and an empty tests array. Approval is independent and bound to one revision. A replacement lists the revisions it reconciles as parents. Recompute estimates instead of storing overrides.

For each distinct selected item, error equals recorded cents less audited cents. Positive means overstatement. Observed amounts count each distinct item once. Multiply each error by its weight to estimate the population total.

| Method | Weight for one distinct item |
|---|---|
| Random or systematic | Population count divided by draw count |
| Stratified | Stratum count divided by draws in that stratum. Split by absolute recorded amount below AUD 1,000 versus at least AUD 1,000. |
| Monetary unit | Total recorded population value times hit count divided by the product of draw count and recorded item value. All recorded amounts must be strictly positive. |

Sum positive contributions for projected overstatement and the magnitude of negative contributions for understatement. Net is their difference, absolute is their sum. The implementation uses exact fractions through aggregation. It compares the unrounded absolute estimate with tolerance and rounds displayed totals individually to cents, halfway away from zero. Consequently displayed components can differ from a rounded total by one cent. At or above tolerance, reduced transaction coverage is unavailable. Projections are point estimates only and remain separate from workpaper adjustments.

A revised or conflicting testing decision, or growth in the immutable population, makes an evaluation stale. Approval never transfers to a new revision. Only when every active evaluation is reviewed and opts into sampling coverage may Completion exclude untouched rows outside the reviewed selections. Drafts and pending retirements block completion. Retiring requires separate review. An evaluation may cover at most 100,000 population rows and the editor supports up to 2,000 draws.

## Trial balance comparison in 1.1

A balance event targets its ledger **event ID**. Its ledgerHash identifies that event’s Parquet bytes. The source and sourceHash identify the separate trial balance file by name and SHA-256. The log retains its normalised rows, not the source file. The trial array stores account, opening and closing. The movements array stores account, debit and credit from the accepted ledger population. The account code is a unique string per array. All four amount fields are canonical decimal strings of integer cents with up to 38 digits. Opening and closing are signed, debit and credit unsigned. There are no floating point values or implicit tolerance.

Join the union of account codes by exact string equality. Missing ledger activity means zero movement. Missing trial balances have unknown opening, expected, closing and difference amounts. Otherwise expected = opening + debit − credit. Difference = closing − expected. Flag missing trial balances and nonzero differences. Separately flag nonzero opening, closing and ledger net totals. An exception requires an investigation and every submission requires a conclusion. The server and archive reader check the ledger link, fingerprint and debit and credit control totals. The browser re-runs the saved Parquet on reopen to compare per-account movements before review.

The same revision and independent review rules apply as for papers. On sync, submit the ledger before its balance events and submit the review after its balance event in separate requests. No automatic field merges apply to comparisons. Each replacement references all reconciled parent IDs.

## Incremental transfer

Desktop and browser clients request chunked sync. A PDF or Parquet event above 1,048,576 base64 characters travels with a blank data field and a descriptor in the response blobs map keyed by event ID. For uploads, POST to /api/transfer with eng, id, hash, length and action status to enumerate staged parts, then write with zero-based part and data. Finalise via a single-event sync request. Download via action read with the same descriptor and part number. The receiver checks the decoded file fingerprint before advancing the cursor. Staging is scoped to engagement, actor, event and hash. The server purges day-old upload chunks during the next status check. Session grants and transfer caches are device metadata and never appear in snapshots.

## Revisions and analytical records

Paper events retain the risk, assertion, work performed, adjustment, conclusion and pairs of transaction target and decision revision. Threshold events store the benchmark in cents and rates in basis points. Both follow the parent revision rule. Reviews can refer to decision, completed paper, threshold, balance, evaluation, risk, lead schedule or misstatement register revisions. A completion checkpoint lists all non-checkpoint event IDs in sorted order. A changed set requires reassessment.

Ledger events store their input fields in Parquet. The manifest and ledger event fingerprint must agree. The original CSV fingerprint is distinct from the Parquet fingerprint. The general ledger and transaction populations are independent.

The 0.2 sample fingerprint is SHA-256 of compact UTF-8 JSON arrays [UUID,cents,currency] ordered by UUID. The draw function in src/sampling.ts specifies the random stream, selection ordering and allocation. Persisted selections are ordered UUIDs with replacement possible for monetary unit testing. This is an experimental algorithm without professional validation.

The optional .auditx envelope contains the ASCII prefix OpenAudit-1, a random 16-byte salt, a 12-byte nonce and AES-256-GCM ciphertext with the 16-byte tag appended. The prefix is authenticated additional data. Derive the key from the UTF-8 passphrase using PBKDF2-SHA256 with 600,000 iterations. The decrypted content is an ordinary .audit file. The CLI validator accepts plaintext snapshots.

## Agreement evidence in 1.21

A retained agreement is a doc event with contractPages, separate from invoices, requests, counsel responses and other special-purpose evidence. Its original bytes remain at the standard evidence path. A claims or laws revision can carry 1–100 confirmed contracts entries. Each cites a document event ID and matching SHA-256, positive paragraph number, normalised region with one-based page, category, human-checked quotation and audit relevance. Link kind register has a null reference. Claim or obligation links identify a matter in that same claims revision or an obligation in that laws revision. Risk and paper links identify exact event revisions. Superseded sources require reassessment. Paragraph numbering is per page. Human review establishes transcription accuracy and relevance.

Version selection covers all historical events. Older files retain their minimum compatible version. Reject 1.21 content labelled as an earlier format. Update all clients and the firm server together before enabling contract work. Clients send contracts=true on sync and check for support in the profile before uploading findings.

## 2.0 profile

The compatibility export keeps the minimum compatible 1.x version. Use **Verified portable 2.0** explicitly to include a human-readable member inventory. The 2.0 profile requires all applicable 1.21 checks and one additional file, integrity/inventory.txt. Its digest is in manifest.json. All names are case sensitive. No other additional members are permitted. See manifest.schema.json and event.schema.json.

The UTF-8 inventory uses LF, a final newline and literal tabs between columns. Start with OpenAudit 2.0 and then the headings Sequence, Event, Kind, Target. Each subsequent line holds the one-based audit-trail sequence, event ID, payload kind and target ID in original order. After those lines write the headings SHA256 and File. Write lowercase digest and relative path for each manifest member except the inventory, sorted by ASCII path. The manifest itself is outside its digest list. Readers must reconstruct the inventory independently. An inventory is an integrity aid. Establish provenance using independently retained digests or signatures.

```sh
python3 specifications/portable.py input.audit --v2 --write preview.audit
node validate.mjs --json preview.audit
cargo run --locked --manifest-path specifications/rust/Cargo.toml -- preview.audit
```

TypeScript callers can use snapshot(events, true) and restore(file) in src/archive.ts. Python callers can use read and write(..., v2=True). The standalone Rust library exposes read(path) and checks stored members, fingerprints, engagement consistency, revision ancestry, attachment references, ordered indexes and the 2.0 inventory. It does not validate domain rules, grant access or approve filings. Use the full validator before import. Retain originals. Avoid downgrading a 2.0 copy or distributing it to older clients.

For a damaged stored member with a readable ZIP directory, use `python3 specifications/recover.py damaged.audit donor.audit --sha256 TRUSTED_ORIGINAL_DIGEST -o recovered.audit`. Only members that fail ZIP reading are candidates. The tool requires an independent pre-damage SHA-256 of the entire original file and a second copy with intact corresponding bytes. It verifies the complete reconstructed bytes and independent reader, then creates a fresh output exclusively. It never edits the source. Without trusted inventory or a matching donor use a verified backup. Check the output with the Node validator as well.

## Evidence workbench extensions · 0.39

The 1.x and opt-in 2.0 containers retain the existing event-level extension contract. Current readers preserve these values with the event and keep the original PDF unchanged. Update clients and servers together. Older tools can preserve a field without checking it.

- `org.openaudit.extraction` on a document carries classification, pages, optional literal layout, warnings and candidate lines with one-based source pages.
- `org.openaudit.allocations` on a matched decision is an array of {doc, cents} in exact link order. Each document target occurs once. Nonzero signed integer AUD cents must match the document sign, respect its amount and sum to the transaction. Across current matched revisions identical file digests share capacity. A missing extension uses the whole amount of each linked document.
- `org.openaudit.bank` on a reconciliation workpaper carries source name, SHA-256, opening and closing AUD text, listing sign and statement lines with transaction target IDs. No original spreadsheet bytes are embedded.
- `org.openaudit.excel` on an imported draft revision records the XLSX SHA-256 and one-based Updates row. The parent identifies the prior editable revision.

Node replay checks settlement semantics. Use the full validator and completion checks in addition to independent inventory readers.

## 2.0 migration check

Run `python3 specifications/migrate.py old.audit --output new.audit` with Node 24 and project dependencies. The destination must be new. Both readers check the original and the new copy. The Python reader compares events, revision IDs, extensions and attachment bytes. Keep the original. Python checks the envelope independently of the application. The application also checks workpaper financial revision links, trial import details and statement document, hash and page references. The `org.openaudit` extensions for trial, opening, binder, financial-source, design, tailoring, cycle and statement-checks travel with their events. Preserve unknown extensions.

## Client evidence receipts · 0.45

For new portal intake, each document has a `payload.value.request` UUID and an identical `org.openaudit.request-receipt` extension across the response. The extension includes the request and submission UUIDs, title, recipient, submission and acceptance timestamps, accepting staff account, optional typed acknowledgement and ordered list of PDF names and SHA-256 hashes. See [the schema](../src/intake.ts). The Node and Python readers compare the manifest against the entire group of document events. The matching bytes must still pass ordinary archive fingerprint checks. Older documents can carry a request ID alone. This extension does not authenticate an author or transport portal messages, rejected PDFs, reminder logs or tokens.

## Three-reader verification

Use Node 24, the locked npm dependencies, Python 3.10+ and a Rust toolchain compatible with the locked crates. Run these commands at the repository root. After building the reader the file checks work offline.

```sh
cargo build --locked --manifest-path specifications/rust/Cargo.toml
reader=specifications/rust/target/debug/openaudit-reader
python3 test/interop.py --rust-reader "$reader"
python3 test/portable_readers.py "$reader"
python3 specifications/migrate.py original.audit -o verified.audit --rust-reader "$reader"
python3 specifications/compare.py --rust-reader "$reader" original.audit examples.zip > results.json
```

Only supply a trusted local executable to `--rust-reader`. Use the .exe suffix on Windows. The migration command runs Node and Python, plus Rust when requested. It checks that the source has not changed and publishes the verified temporary output as a new file using a hard link. Choose a destination on a filesystem supporting hard links. A refused overwrite, failed reader or incompatible filesystem leaves the source intact.

The comparison command checks each named .audit file and each .audit member of a synthetic kit ZIP without writing archive paths to disk. Outputs include the input and output hashes, source format, reader names and counts. Converted packages are temporary. ZIP timestamps can vary between runs. Use the migration command to keep a particular conversion. A report includes filenames, so handle it as sensitive metadata.

The generated matrix tests formats 0.1, 0.2 and 1.0 through 1.21. Node and Python read the source, then all three readers check the resulting 2.0 file. Python compares all decoded events, extension values and attachment bytes. Rust independently checks inventory, attachment paths and hashes, event indexes and the revision graph. Each parent must be distinct, exist, have the same target and event kind, and be part of an acyclic history. A valid parent may follow its child in storage order. Document and ledger data fields must be empty on disk. The structural fixtures use illustrative bytes and do not test PDF or Parquet rendering.

In the workbench, **Check portable file** and **Verified portable 2.0** use the TypeScript implementation locally. They require no Python, Rust executable or server. Preserve extension numbers outside the safe JavaScript integer range as strings. The independent tools supplement the workbench and do not replace application-specific financial or audit checks.

## Adaptive programmes

The optional risk extension `org.openaudit.programme` contains `basis` and `change`. AU-2 basis records the version, area and five boolean profile answers, original rationale and ordered choices. A choice binds a stable rule key to a unique step UUID or a null step and an exclusion reason. The rule catalogue and starter text are versioned in src/programme.ts and src/methods.ts. Preserve them when introducing a later edition.

The application replays the original draft against its rules, requires the same basis throughout the risk graph and checks the reviewer against the revision ancestry. Approval refers to the exact risk revision. A linked workpaper retains its historical revision and step. Later changes reopen work without altering that history. The reference Python and Rust readers check archive structure and integrity. Application-level methodology checks run in OpenAudit. Earlier `org.openaudit.tailoring` data remains readable.

## Firm methodology editions

The optional AU-2 basis field `edition` stores a strict `OpenAudit Methodology 1` (legacy) or `OpenAudit Methodology 2` object. The portable object contains `series` and `revision` UUIDs, a positive `edition` number, `title`, `area` and one to eight ordered `rules`. Each rule pairs plain procedure text with an assertion, method and one of the six fixed conditions defined in src/methodology.ts. No executable expressions are supported. Supplemental keys use the one-based position in the original rules array, including positions skipped by conditions.

Application replay rebuilds the applicable procedures, preserves the basis through each risk revision and rejects inconsistent content under a repeated edition revision ID. Prior drafts with no edition retain their AU-2 behaviour. Keep approval history in the separate firm journal. Clients advertise `methodologies` when syncing these records. The portable format version remains unchanged.

Format 2 requires an additional `period` object with `label`, inclusive ISO calendar dates `start` and `end`, and a nonempty public `standards` reference. The engagement period label must match after trimming. The AU-2 basis also requires `periodReview` with identical start and end dates and a nonempty engagement-only `note`. Both objects remain fixed through revisions. An undated edition or an unmodified base programme cannot carry a period review. Application validation checks these fields on restore and team sync. Offline differences across separate plans are reported at Completion. The additional capability for affected firm and engagement records is `methodologyPeriods`. No container version change is required.

## Accounts preparation exchange

`OpenAudit Accounts 1` is a separate UTF-8 JSON file for one template and one reviewed reporting revision. See [the schema and reader](../src/accounts-pack.ts). It contains engagement and report UUIDs, the report period end, the ordered reconciliation, lead and optional register revision UUIDs, the trial source digest, template and preparer, three policy strings and ordered caption records. Each caption has text and a nullable one-based policy index. Blank strings are valid during preparation. Complete the policy prompts to export. There is no change to the portable engagement format.

The derived facts.json adds a nullable one-based note number to each statement line. Only mapped lines identify a note. Notes retain raw ledger account cents and add presented decimal AUD amounts. Equity, revenue, liabilities and other comprehensive income reverse the ledger sign. Each note must match both period totals and current posted adjustments exactly. Movement is current less prior. Office files and facts.json are outputs only.

## Returned accounts checks

The optional workpaper extension `org.openaudit.returned-accounts` records the reporting revision, template, checker, returned filename, SHA-256 of each input, total comparisons, findings and retest history. It requires the ordered `org.openaudit.financial-source` IDs from that report. Older files need no migration. Node validates the extension and revision references. The independent portable readers check the archive envelope and do not reperform this procedure.

- Each record has exactly one returned-file digest, `workbook` for Excel or `word` for DOCX. Word and Excel use separate workpaper histories. Word findings use `Word!P22` for the 22nd top-level paragraph or `Word!T1R2C3` for table 1, row 2, column 3. Counts are one-based and paragraphs and tables count separately. A Word retest retains its source revisions and requires a separate reviewer from the checker and submitter. The Python reader checks the recorded Word history. The two input documents remain external.
- The five sheets are compared cell by cell against a new export from reviewed balances and the selected preparation. Amounts use integer AUD cents with zero tolerance. Numerical cells are read at their stored value. Use decimal text for large amounts. Blank amounts, fractions of a cent and ambiguous layouts stop comparison. Reference and narrative cells compare as text. Order among identical sets of source approval rows is immaterial.
- Both periods use returned values at the original row positions and the reviewed account grouping. Checks cover profit, comprehensive income, assets, liabilities, equity, cash movements, opening balances against prior closing balances, account movements and adjustments, account sums by note and note amounts against statements. Changes to note numbers, captions, policies, raw ledger cents and references are separate comparison findings.
- Each finding has a sheet and cell, check, label, expected and observed values and an explanation of up to 500 characters. Blank explanations mean open. Each previous check belongs to the same workpaper. With the same report and preparation digest, only identical findings inherit explanations. A changed value reopens that check. Absent cell and check pairs appear in `cleared` for that retest. A changed baseline sets `restart` and carries forward neither explanations nor clearance claims. Earlier revisions remain in the trail.

## Disclosure assessment records

The existing workpaper extension `org.openaudit.disclosure` accepts the historical ordered 15 topics or the AU-1 assessment with 21 ordered topics. The latter records start, report end, profile, decision, authority, rationale and a wording fingerprint. Every included topic needs a written reference. An optional note number is one-based and its caption must match the pinned reporting mapping. Exclusions need a reason. Outstanding items can retain follow-up text. The source IDs retain their original order.

AU-1 can include `assessment.evidence` with a nonblank `accountsBy` and up to 500 entries in `returns`. Each entry names the exact submitted return revision UUID, its independent review UUID, one primary topic (1–21 in checklist order) and a conclusion (1–1,000 characters). Field names are `revision`, `review`, `topic` and `conclusion`. Each return target occurs at most once. The report, template, engagement and financial sources must agree. A later submission can carry an unchanged record with its original preparer. Descendants retain the evidence structure. The reviewer must be distinct from the submitter and both preparers.

Validate historical references against their original revisions. For a current assessment separately compare every active return for that report and template, including clean retests. A new revision, conflict or missing approval requires reassessment. Earlier records remain readable. See [the workflow](../docs/WORKFLOWS.md#067069--disclosure-reassessment).

The fingerprint is SHA-256 over the UTF-8 JSON array produced by `wordingHash` in [disclosures.ts](../src/disclosures.ts). The array contains the edition, template, engagement ID, reporting revision, period end, ordered source IDs, trial balance digest, trimmed policy strings and ordered triples of caption, policy number or null and trimmed note wording. It excludes JSON whitespace and preparer identity. The caller uses the current reviewed figures and the original report revision. This is a separate comparison from the raw file digests in returned workbook testing.

The pack export gate requires a unique, current, completed, independently reviewed applicable assessment and matching wording when a record exists. An excluded template can have its own documented and reviewed workpaper but is ineligible for that export. Prior 15-topic entries retain their historical workflow semantics. A new assessed pack requires AU-1. The portable envelope version is unchanged.

## Group preparation records

The optional workpaper extension `org.openaudit.group-preparation` version 1 stores the period end, rate source and assumptions, reserve code, listing name, original SHA-256, parsed inputs and optional comparison trial with name, hash and signed cents. The Node reader and firm server replay the calculation during workpaper validation. Historical summary-only workpapers remain readable. Independent envelope readers do not perform the accounting checks.

- Use comma-delimited UTF-8 or a single visible, unmerged macro-free XLSX sheet. Columns in order are `entity,account,group,currency,opening,closing,open_rate,close_rate,basis,journal,counterparty`. The last heading is optional for earlier files. Names and codes use up to 80 ASCII letters, digits, spaces, dots, underscores and hyphens, beginning with a letter or digit. Codes are case sensitive. Use separate local account identifiers for each counterparty.
- Signed amounts have at most two decimals. Rates are positive AUD per unit with up to eight decimals. AUD rates equal one. Historical rows use one unchanged rate. Closing and Average each require consistent period rates per component. Local totals must balance in both periods. Each conversion uses integer arithmetic and rounds half away from zero at the line level.
- For each source line, activity is the local movement at the supplied closing-column rate. The rate effect is opening at that rate less opening at the opening-column rate. Rounding is the remaining cent difference between translated movement and these two effects. Opening reserve less the sum of activity, rate effects and rounding equals closing reserve. The reserve accounts balance each component before eliminations.
- Each AUD elimination journal offsets two components. Use a distinct journal ID, one row per entity and local account within the journal, and the group code of the corresponding source. With the extra heading, tag the original reciprocal rows. An elimination counterparty, if provided, must agree. Earlier files infer partners from paired journals and cannot detect a missing journal for undeclared accounts. Source plus total eliminations must be zero on every tested account in both periods.
- The optional independent trial uses `account,opening,closing` and must itself balance. The same comparison as Group audit checks the union of group accounts in both periods, including absent zero balances. An exception count includes one per failed reciprocal account and one per failed comparison account. A difference can affect both checks.

The ZIP contains group.json, conversion.csv and translation.csv, with intercompany.csv and comparison.csv when populated. An exception pack omits the importable trials and journal. A reconciled pack adds trial.csv, component-map.csv and components/Cnnn.csv with pre-elimination trial amounts. The component codes follow sorted entity names within this calculation. Match names again whenever the list changes. Where present, adjustments.csv is a separate Group audit journal. All output amounts in the CSV trials and journal are signed decimal AUD. The in-app group draft uses the same generated bytes and SHA-256 as a manual import.

## Comparative group schedules

Version 2 of `org.openaudit.group-preparation` requires the extended listing, an independent trial and two extra file records, `captions` and `flows`. Each has source, digest and parsed rows including headings. Existing version 1 preparations retain their original rules. The enclosing portable version remains 2.0. Server and Node validation replay the statement calculations. Other readers check archive structure. Only save a reconciled result.

- Map `account,caption,section` once per group account including zeros. Use an assigned Reporting section. Group several accounts under one caption only within the same section. Use up to 150 distinct captions of 120 characters each. Avoid calculated labels. A generated translation reserve goes to Equity.
- The movements heading is `entity,period,operating,investing,financing,exchange,owners,opening_cash,opening_equity,opening_reserve`. Supply one prior and one current row per entity plus the pair for * (eliminations). Use explicit decimal AUD amounts. Inflows and owner contributions are positive. Use presentation signs for opening balances, including a positive credit reserve. Opening equity includes the opening reserve. Use zero for the elimination opening reserve.
- Only the reserve change belongs to other comprehensive income in this exercise. Remove it from the mapped equity figure, leaving the brought-forward balance, then include it in total comprehensive income. No separate translation movement account should be supplied. Cash exchange effects are separate inputs.
- Statement values are exact decimal strings. The total of all components plus eliminations must equal the consolidated figure on every line in both periods. Check financial position, closing equity and closing cash for each column. Current opening cash, equity and reserve must also agree with prior close. Prior opening checks have no earlier comparison and their zero placeholders do not evidence agreement. One exception counts each failed column and check combination.
- The ZIP adds statement-checks.csv and statement-movements.csv after successful account reconciliation. The clean archive adds statements.csv and statement-sources.csv. Source rows show debit-positive AUD amounts before presentation sign changes. Match reserve movements to the signed reserve rows and opening reserve inputs. Statement figures are recomputed on replay from the preserved inputs.

## Component workspace origins

A manager-created component uses a separate engagement UUID and the existing portable format. The server stores `org.openaudit.component-workspace` on the first engagement event. The value is lowercase SHA-256 of UTF-8 JSON for the validated assignment in group, workspace, code, name, period key order without whitespace. This binds the server record to the configuration. Client uploads cannot supply the reserved extension. Portable copies preserve the marker and grant no server rights. The parent group component uses the existing trial, hash and source fields for a point-in-time return. Its source text includes the code, label, workspace, balance and review IDs. The hash covers the source file recorded on the balance. No additional authority is inferred from these fields.

## Component reassessment

New group returns may include `data.snapshot` with workspace, revision and review UUIDs and the configured period. Its source label must match the component code and these fields. Version 0.58 labels can be read from the right to allow separators within a period. Rechecking compares the exact ordered trial and source fingerprint with the currently reviewed component. The sync grant's checkedGroup ID and check time stay on the device.

The server may append a group event authored by Component return check with one parent and `org.openaudit.component-recheck` containing version 1 and a nonempty list of unique component codes under codes. Replay must reproduce the parent with ready false, conclusion and resolution empty, and only the named returns cleared. Set data, received and paper to null and review and findings to empty strings for those components. Keep the original revisions. No new archive member is required. Validate with current readers before relying on the history. Structural replay alone cannot verify an external component file or authenticate server provenance.

## Digital statement follow-up

A draft paper may carry `org.openaudit.digital-review` with the report UUID, checkedBy, file, taxonomyHash, instanceHash, previous comparison parent UUID or null, and ordered rows. The financial-source extension names the balance, lead and optional register in report order. Both hashes are lowercase SHA-256. The comparison retains no XML bytes. Existing archive versions and section names are unchanged.

Each line has a Current row and a Prior row with concept, statement, label, period type, context, period, note, expected, observed, difference and explanation. Monetary strings use AUD, with difference equal to observed less expected in exact cents. Submitted differences require explanations. The training taxonomy is regenerated from the named historical revisions. Node also checks statement reconstruction and the schema fingerprint. The Python reader checks the references, ordered pairs, arithmetic, explanation and review restrictions separately.

A generic workpaper edit carries the comparison unchanged. A retest starts a draft on the preceding paper revision. Compare only within a report and taxonomy. Derive items no longer seen by comparing the old and new rows at the same index. Never infer that an item was resolved solely from a new baseline. Revisions and their independent reviews remain in the journal.

## Comparative reconciliation receipts

A paper can carry `org.openaudit.comparative-review` alongside `org.openaudit.financial-source`. The report ID refers to the reviewed current report. The prior report ID is external to this engagement. The record includes the previous comparative revision if retested, checker, change count and three SHA-256 fingerprints. These cover the prior archive bytes, the ordered two-year comparison, and the normalised JSON returned by saveSchedule. The referenced adjustment file stays separate from the archive.

A review of that paper requires `org.openaudit.comparative-replay` with the same report IDs, count and three fingerprints. Both the checker and the submitting author must differ from the reviewer. Preserve the receipt on export and retain prior approvals with their original revision. Node and Python validate the links without retrieving either external file. Use the [review workflow](../docs/WORKFLOWS.md#064--comparative-review) to replay the actual inputs.

## Cycle jobs and follow-up

The [job schema](../src/cycle-map.ts) accepts version 1 rules and mapping, or version 2 with an optional second mapping and sample (use null for either unused field) and a whole-day interval from 0 to 3650. Source columns are ordered as reference, party, stage, date, amount and sequence. A version 2 job records the seed and size when sampling. The workpaper extension `org.openaudit.cycle-job` holds the job. Older drafts can supply `org.openaudit.cycle` rules and an optional `org.openaudit.cycle-map`. Version 2 uses a version marker for the older rules field to prevent silent single-source replay.

The [run fingerprint](../src/cycle-run.ts) is SHA-256 over compact UTF-8 JSON of an ordered array containing the string `OpenAudit cycle 2`, both input byte digests (null for absent B), the parsed job, analysis, selected group indexes and ordered follow-up queue. Filenames, execution timestamp and scheduler date are excluded. Group indexes and sequence indexes are zero-based. Combined record numbers start at 2. The mapped records array gives the original A or B record label at index number minus 2.

A local `OpenAudit cycle follow-up 1` file names that run digest and up to 100,000 responses. IDs are group-N or sequence-N and must be unique members of the queue. Each response records Explained or Escalated, a reference of 1–120 characters and a reason of 1–300 characters, at most 960 UTF-8 bytes per serialised response. Downloads use queue order. The findings draft records SHA-256 of the compact response file. Reviewers must retain it separately from the portable archive. See [replay](../docs/ANALYTICS.md#verify-cycle-responses).

## Specialist assessments

A paper may carry `org.openaudit.specialist`. Keep the practice, criteria, units, owner, due date, response, lowercase SHA-256 hash of the original listing and ordered observations. Retain the original file separately. Import 1–5,000 rows headed `reference,quantity,rate,observed` in this order. Trim headings and compare them case-insensitively. Trim values, require unique case-sensitive references and preserve decimal strings. Quantity and rate are unsigned with up to eight fractional places. Observed accepts up to two.

Multiply quantity by rate with exact arithmetic. Round once, half up to two places. Subtract this expectation from observed. Review engagements, agreed-upon procedures and sustainability flag every nonzero difference. SMSF and internal audit use a rate between zero and one inclusive and flag only shortfalls. For internal audit, use whole counts, enforce observed ≤ quantity and round the exact required passes up to a whole count before comparing.

New schedules include `followUp` with preparer `by`, `previous` (null for the initial draft, otherwise the preceding revision UUID), practice-specific `context` and `answers`. Each answer records one flagged reference, outcome (Explained or Escalated), evidence and reason. Submission requires context and exactly one response per flag. Preserve the assessment unchanged during submission. A retest creates a new draft on the same target. Historical schedules without followUp retain their earlier semantics.

A separate reviewer approves the submitted revision with `org.openaudit.specialist-replay` on the review event. Store the same hash and practice, along with integer row count (`count`), flag count (`flagged`) and escalation count (`escalated`). Compare against that exact revision. The receipt records a check and cannot prove possession of the original bytes. See the [five worked examples](../docs/WORKFLOWS.md#specialist-replay) and [handling precautions](../deployment/HARDENING.md#staffing-and-specialist-schedules).
