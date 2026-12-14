# Incident-scoped publication approvals

Issue #4: opt-in incident-v1 fingerprints bind a review to a single incident and its canonical dependency graph (evidence metadata and content hashes, source metadata, organisations, all incident fields). Existing reviews without fingerprintScope or with dataset-v1 retain the original whole-dataset semantics. The existing datasetFingerprint field holds the digest for the explicitly selected scope; no automatic migration or new approvals are created.

To issue a new approval, a maintainer independently reviews the incident and dependencies, computes fingerprintIncident(dataset, incidentId) from ingestion/publication/eligibility.ts, sets fingerprintScope to incident-v1 and stores the resulting digest in datasetFingerprint. All existing rights, primary evidence, identity and evidence-byte checks remain in force.

This is a prerequisite, not a complete incremental publisher. The snapshot builder still rejects any ineligible incident in its input and refuses removals. A future projection must retain previously approved versions, detect shared dependency conflicts and support reviewed withdrawals. External identity ledger decisions are not yet part of publication inputs: materialize and review any identity changes before publication; do not use this feature to bypass a revocation or correction. The current production approvals are unchanged. No automatic publication policy is enabled.

Tests cover unrelated additions, changed dependencies, legacy compatibility and unchanged review safeguards. Run npm run check before merging.
