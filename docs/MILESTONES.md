# Synthetic pilot engineering log

All reference READMEs and repository licence files were reviewed at the pinned revisions below. Follow the licence link before reuse. No source, prompts, illustrations or training data were incorporated from the reference repositories. The separate Astryx evaluation uses published packages. Any future copying requires a new review of the actual material and preservation of its required notices.

| Reference and reviewed revision | Terms | Decision |
| --- | --- | --- |
| [open-legal-products/mike](https://github.com/open-legal-products/mike/tree/5d22cf22ef069e5bbfd191bf1aac927fd0aa91a4) | [MIT](https://github.com/open-legal-products/mike/blob/5d22cf22ef069e5bbfd191bf1aac927fd0aa91a4/LICENSE) | Workflow only |
| [thinkst/canarytokens](https://github.com/thinkst/canarytokens/tree/9204804111c0b7455a086956fbf61c99a6538270) | [GPLv3 with project terms](https://github.com/thinkst/canarytokens/blob/9204804111c0b7455a086956fbf61c99a6538270/LICENSE) | Independent implementation only |
| [thinkst/opencanary](https://github.com/thinkst/opencanary/tree/dedc8e37305d0bc412edbdd9e2bcbd79788a080f) | [BSD-3-Clause](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/LICENSE) | Isolation pattern only |
| [Tcotl/AgentCapture](https://github.com/Tcotl/AgentCapture/tree/6af7fa8319b541a6af9b1a20700bd8e225f244b0) | [AGPL-3.0](https://github.com/Tcotl/AgentCapture/blob/6af7fa8319b541a6af9b1a20700bd8e225f244b0/LICENSE) | Concept only, no code |
| [Nutlope/hallmark](https://github.com/Nutlope/hallmark/tree/04977e15f3dfd6ee4b74c887dac3eb52665d6c92) | [MIT](https://github.com/Nutlope/hallmark/blob/04977e15f3dfd6ee4b74c887dac3eb52665d6c92/LICENSE) | Design audit only, no photo assets |
| [heydamir/unslop](https://github.com/heydamir/unslop/tree/86c7e48a902b3ebab404a79489efdf16ae068773) | [CC BY 4.0](https://github.com/heydamir/unslop/blob/86c7e48a902b3ebab404a79489efdf16ae068773/LICENSE) | Design principles only, Damir Sokolovsky |
| [meta/astryx](https://github.com/meta/astryx/tree/87a584727a31fb89f60b886c1b47734ddbc4fafd) | [MIT](https://github.com/meta/astryx/blob/87a584727a31fb89f60b886c1b47734ddbc4fafd/LICENSE) | Experimental package only |
| [mattpocock/skills](https://github.com/mattpocock/skills/tree/558baad362af1352fb24c7998d758ba15ed8d581) | [MIT](https://github.com/mattpocock/skills/blob/558baad362af1352fb24c7998d758ba15ed8d581/LICENSE) | Process only |
| [janestreet/agent_skills](https://github.com/janestreet/agent_skills/tree/45a7e47ad18b692e0df94df5619bc38b482f3d51) | [MIT](https://github.com/janestreet/agent_skills/blob/45a7e47ad18b692e0df94df5619bc38b482f3d51/LICENSE.md) | Specification only |
| [Gradiated/grad](https://github.com/Gradiated/grad/tree/8f20cf189fbbb81f42f59bbbbaba4279c9ac608b) | [MIT](https://github.com/Gradiated/grad/blob/8f20cf189fbbb81f42f59bbbbaba4279c9ac608b/LICENSE) | Specification only |

## 0.27 · Matt Pocock

Reviewed grill-me, to-spec and tdd. [Engineering](ENGINEERING.md) records the review interview and test-first specification process. Migration fixtures now exercise both legacy and every 1.0–1.20 manifest with an extension-bearing record. Full feature histories have separate domain tests. Removed premature 1.20 version selection. Sampling now rejects duplicate population identifiers and tests order independence across all designs, with 156 independent projection comparisons. The two macOS architecture check failures were already fixed at 125096c. No formal AUASB coverage was changed. Independent professional review remains outstanding.

## 0.28 · Mike

Reviewed the README, local deployment, safe testing and security docs. Reused the workflow idea with existing PDF.js and self-hosted deployment. Test synthetic PDFs in Litigation and claims or Laws and regulations under Document review. Review the highlight, transcribe scanned or rotated pages manually, select a topic and link, explain relevance, confirm and save the register. Only confirmed findings and referenced PDFs persist. Read-only review reopens the original region. Revised registers inherit review and conflict rules. Local matching is heuristic. It cannot establish legal effect, quote accuracy or audit sufficiency. No hosted inference, credentials, telemetry, copied legal templates or model dependency.

Tests cover categories, ambiguous language, downgrade refusal, mismatched hashes and invalid references. The offline browser test verifies both registers, manual page warnings, source deduplication, Excel hyperlinks and Python interoperability. Before distribution, the signing workflow can now wait for the exact build commit to pass. It still requires the original successful main-branch build and empty matching draft.

## 0.29 · Canarytokens

Studied the README, throttling and webhook failure policies and custom GPL terms. Wrote an independent, labelled opt-in drill with separate IndexedDB storage, deduplication, bounded delivery and manual acknowledgement. Synthetic request packs contain a fabricated checklist. The standard evidence and portable exports remain inert. The browser test checks offline activation, persistence, acknowledgement and ordinary exports. Unit tests cover invalid codes, no passive requests and retry limits. No upstream server, agent, hidden remote resource or credential handling is included.

## 0.30 · OpenCanary

Reviewed the README and container deployment guidance. The optional Compose exercise profile uses a separate Unix socket and SQLite event journal. Tests cover access, redaction, rate limits, expiry, acknowledgement and container isolation from a running PostgreSQL fixture. No third-party daemon, real credentials or vulnerable service is installed. See [operator instructions](../deployment/HARDENING.md#isolated-listener).

## 0.31 · AgentCapture

Read the project overview and licence for the automated-access threat model only. No AGPL material was incorporated. A constant synthetic configuration and inert marker path feed the isolated journal. Tests exercise exact paths, silent unknown routes, time grouping, reopening, no submitted identifiers and denial in Docker. No client fingerprinting, credential collection, outbound alerts or active response.

## 0.32 · Hallmark and Unslop

Reviewed both design READMEs and their hierarchy, typography and review guidance. Captured the synthetic evidence viewer, Completion dashboard, Risks and Sampling before changing styles. The shared workbench uses a cool neutral background, stronger blue selection, clearer headings and field boundaries, and tabular amounts. SwiftUI and Fluent retain platform controls. No workflow changes, external fonts, photo assets or remote theme.

Run `python test/design.py OUTPUT [BASELINE]` against the built app before and after changes. The script exercises offline keyboard navigation, dark, forced-colour and narrow views. Pass the first directory as BASELINE on the second run to compare headings, fields and action inventory. Also run `python test/desktop.py`. Screenshots and control comparisons do not certify accessibility or replace testing with assistive technology.

## 0.33 · Astryx

Reviewed the repository and published core README, neutral theme setup and button API. [The separate browser experiment](../experiments/astryx/README.md) uses pinned MIT packages. A clean install, package audit and offline keyboard and filter test covered the prototype and control. The extra 162941 gzip bytes for this example and the beta dependency weigh against a broader migration. No application dependencies changed.

## 0.34 · Jane Street

Reviewed the agent skills README and Socratic tutor skill. The [training specification](TRAINING.md) describes an isolated synthetic exercise, diagnostics, one prompt per turn, an independent 0–5 skill map, delayed review, a rubric and negative acceptance cases. No runtime code or automated professional assessment. A qualified auditor must approve the curriculum before a pilot.

## 0.35 · grad

Reviewed the README, trace workflow and local and self-hosted options. The [triage design](CLASSIFIER.md) specifies generated inputs, closed labels, family splits, baseline comparisons, proposed abstention gates and rollback checks. No hardware was confirmed. No traces, package installation, training, model dependency or inference is part of OpenAudit. The 0.34 and 0.35 documents do not change the 0.33 application version.

### 0.33 release verification follow-up

The first Windows candidate timed out waiting on the laws-register fixture. The timeout alone did not establish the cause. Integration tests used overlapping random port ranges and several waited on stdout without observing early process exit. Test servers now bind loopback port zero so the OS chooses an available port. Fixtures check the full readiness line and fail promptly on exit, invalid output or startup error without logging configuration. Normal fixed-port startup is unchanged. Regression tests cover exit before readiness and two simultaneous listeners.

## 0.36 · Distribution and reliability pilot

The [pilot guide](PILOT.md) distinguishes working features from remaining acceptance gates. Normal releases retain the ad-hoc macOS signature and detached Cosign verification. The protected publisher paths need a credentialled run and independent install tests. The update tool stages local packages. A scheduled SQLite job performs actual isolated recoveries.

Independent Python and TypeScript round trips cover 2.0 inventory and exact reconstruction from a matching donor. The separate Rust reader uses zip, serde_json and sha2 for a structural interoperability check. Its dependencies are outside the desktop runtime. The application gained optional OIDC assurance policy, local cursor locking, transfer recovery, offline search, PDF comparison, supplier checks, four review thread actions, draft rollover, journal review, finite-population planning and synthetic Australian reconciliation tools. The VBA module is source only. No refactoring of standards decisions, telemetry or model service was added.

## 0.60.1 · Application identity and documentation

Reviewed the layout of [ArtCraft](https://github.com/storytold/artcraft), [ArtCraft-X](https://github.com/storytold/artcraftx) and [ArtCraft Services](https://github.com/storytold/artcraft-services). The centred introduction, workflow previews, downloads, guide index and source map use OpenAudit text, original ledger artwork and synthetic app captures. No third-party code, branding or images were imported. Run `python test/documentation.py` to check local references. Regenerate example views with [the design check](../test/design.py) and [reporting exercise](../test/advanced.py) using synthetic records only.

## Studio workspace

[PDFCraft](https://github.com/storytold/pdfcraft) informed the PDF toolbar and reading area. [LightCraft](https://github.com/storytold/lightcraft) informed the charcoal workspace, filmstrip and inspector layout. Six tabs group the same tools across the standard, Fluent and Swift shells. The owl is an original AI-generated engraving on a charcoal background. The animal-on-tile composition draws on PDFCraft. Build desktop sizes from `app-icon.png` with `npm run tauri -- icon app-icon.png`. No source or brand assets were copied. The [offline design check](../test/design.py) exercises the previews, inspector, zoom and appearance settings.

## 0.80–0.99 · Practice, learning and validation

The staffing and specialist phase added weekly planning, exact calculation examples and independent replay. The training and research phase expanded the existing synthetic exercise and local model interface. Both use the existing dependencies and original implementation. No third-party questions, model weights or service credentials were added.

Check the [practice exercises](WORKFLOWS.md#080089--weekly-planning) with `test/practice_phase.py`. Run `test/practice.py`, `test/training.py` and `test/research.py` for sandbox isolation, saved progress, remediation, simulated answers and source quotes. Run `test/readiness.py` for gate order and evidence integrity. External approvals and real-model testing are outstanding. Use the [independent review brief](ASSESSMENTS.md) before considering any production decision.
