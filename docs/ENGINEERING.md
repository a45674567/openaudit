# Engineering decision record and release checks

Use one narrowly scoped behaviour per change. Use disposable synthetic data in every environment. Work from the applicable AUASB compilation for the engagement period.

## Before implementing a standards rule

Interview the audit reviewer one decision at a time. Ask which entities and periods the rule applies to, which paragraph requires what, which facts software can establish, what the auditor must decide, what changes invalidate a review and what an incomplete record should block. Ask for an applicable example, a counterexample and an ambiguous case. Record the answers in the specification below and resolve disagreements before changing a compliance check.

| Decision | Required evidence |
| --- | --- |
| Applicability | Standard, edition, paragraph, effective dates, exclusions and official link |
| Observable behaviour | Inputs, evidence revisions, allowed actors, output and manual judgement |
| Safety | Missing evidence, superseded review, offline conflicts, reporting and filing consequences |
| Portability | Minimum format, old readers, round-trip invariants and downgrade refusal |
| Approval | Named qualified reviewer, date, decision and unresolved questions |

No approved record means no change to formal standards coverage. Document advisory aids separately. Do not infer legal effects, compliance, professional approval or evidence sufficiency from a text match.

## Implement and verify

Write one failing behaviour test through the public interface. Make it pass with the smallest change, then refactor while it stays green. Repeat for negative cases. For format changes exercise TypeScript and independent Python readers and writers, original bytes, hashes, extensions, IDs, revisions, ordering, superseded features, valid older versions and refused downgrades. Never rewrite the input archive. For sampling compare to Python rational arithmetic before rounding and cover signs, boundary cents, repeated monetary hits and deterministic replay.

Run npm test, npm run build, python test/interop.py and python test/projections.py after each feature. Use bash test/postgres.sh for the server and the Test and build workflow for the full browser and native matrix. Require a successful run for the exact release SHA. Verify signed downloads following [release verification](../deployment/SIGNING.md). Record the references, outcome, checks, omissions and licence decisions in [the milestone log](MILESTONES.md).
