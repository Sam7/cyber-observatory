# Unified incident resolution — first slice (issue #4)

CanonicalDataset remains the source of truth. Official notices and research candidates now share indexed candidate retrieval. Exact organisation aliases, document URLs and source-record IDs are review signals, not merge authorization. Title mentions are weaker signals. The existing reviewed identity primitive remains unchanged.

Run npm run data:review:sources after collection. The generated data/generated/source-review.json lists stable document-scoped leads, candidate canonical IDs, reasons and the canonical fingerprint. Reviewers and scheduled researchers should inspect this alongside the research queue, verify source contents and submit existing v1 contributions for established incidents or candidates for new events. Never infer confirmation from a title or register row. The primary overview no longer displays a parallel source list.

This slice does not create canonical incidents, automatically approve evidence, merge or split identities, or deploy new canonical snapshots. It does not yet integrate VCDB intake, incoming-to-incoming clustering, durable revision history, or calibrated matching. Those remain issue #4 work. Existing source snapshot is bounded and its NSW composite keys are not authoritative event IDs. The source-review file is regenerated, not an append-only decision ledger. No new credentials or paid AI dependencies.

Validation: npm run check; npm run data:review:sources. Inspect generated candidates against actual source documents. Do not treat a shared register URL as proof of identity. Verify hosted canonical publication separately.

## Reviewed candidate-to-existing link

The research reconciliation CLI now accepts a candidate decision with action "link_existing", incidentId, contributionId, contributionHash (original candidate hash), datasetFingerprint, reviewer, reviewedAt, rationale, approvedObservationIds and evidenceHashes. Use research:prepare to obtain hashes and identity leads, remove the new-identity-only organisationId, role and partyEvidenceIds fields, and set the reviewed target. Use only evidence hashes referenced by approved observations. Run research:reconcile in dry-run mode before --execute. The receipt preserves the original candidate hash and target; existing incident and organisation IDs are retained. This is an offline reviewed draft, not publication authorization. Existing evidence ID collisions, conflicting dates/impacts and corrections still require separate review. Do not use this path to create a new party or resolve a distinct event.
