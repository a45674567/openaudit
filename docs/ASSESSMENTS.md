# Independent evaluation brief

Use synthetic information only. All gates start open. Arrange assessors independent of the work they review and obtain a separate authorised decision. No automated test or exercise counts as independent acceptance.

## Prepare a candidate

1. Identify the exact full commit from the release. Verify the distribution against the [signing instructions](../deployment/SIGNING.md). Record the package hashes, platform, runtime and configuration in each relevant report.
2. [Prepare the decision packet](PRACTICE.md#production-decision-evidence) outside the repository. Keep reports, review records, remediation and retest evidence together under restricted access.
3. For each gate record scope, assumptions, exclusions, methods, independent expected results, actual observations, exceptions, residual risks and the assessor's signed conclusion. Reproduce at least one successful case and one failure independently. A material change requires reassessment against the new commit.

## Work for each assessor

| Gate | Starting exercise | Required independent challenge |
| --- | --- | --- |
| Numerical | [Sample projection](../test/projections.py) and [specialist calculations](WORKFLOWS.md#specialist-replay) | Recompute boundary values, population reconciliation, negative entries, selection, expected results and rounding using a separately constructed reference. |
| Professional | [Standards matrix](STANDARDS.md) and [inventory](PRACTICE.md#try-the-inventory-case) | Confirm applicability, period, assertions, methodology, evidence sufficiency, sampling design, reviewer independence and wording. Include contrary evidence. |
| Security | [Hardened profile](../deployment/HARDENING.md) | Assess identity and access boundaries, key lifecycle, unauthorised role changes, untrusted documents and tamper handling in an isolated lab. |
| Privacy | [Research and training](../deployment/HARDENING.md#research-and-training) | Map all stored copies, prompts, logs, exports and backups. Verify retention, removal, egress controls and shared-device isolation. |
| Accessibility | [Workspace](WORKFLOWS.md#studio-workspace) | Inspect keyboard and focus flow, resizing, high contrast, screen readers, error recovery and PDF alternatives on every supported desktop. |
| Recovery | [Recovery drill](../deployment/RECOVERY.md) | Restore protected backups on separate infrastructure, reconcile attachments and history, test stale replicas and measure loss and time against approved objectives. |
| Desktop | [Release checks](../deployment/SIGNING.md) | Verify install, upgrade, recovery, removal and platform trust on clean devices. Record unsigned-installer limitations and the firm's policy decision explicitly. |
| Office | [Spreadsheet refresh](../excel/README.md) | Check actual supported Excel and Word versions, protected view, disabled macros, external links, return files and blocked stale revisions. |
| Interoperability | [Portable format](../specifications/README.md) | Reopen historical and new archives in an independent reader. Compare source bytes, hashes, identities, order, conflicts, review and retest histories. |

## Decision

Return unresolved findings for remediation and independent retesting. Retain proof for each closure. The authoriser checks all nine record hashes, dates, identities, delegated authority and any remaining limitations before recording a decision. A complete packet is an input to a human decision. OpenAudit remains a synthetic pilot.
