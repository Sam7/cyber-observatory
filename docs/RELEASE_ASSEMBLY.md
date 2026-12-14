# Incremental release assembly

Run node scripts/assemble-release.mjs <approved-baseline.json> <reviewed-draft.json> <new-output.json> with protected operator inputs containing dataset and reviews. Output is a new file only, not a deployment. Add the reviewed coverage, generatedAt and removals controls required by the existing publication CLI, and use retained verified evidence bytes with data:publish. The existing writer still enforces append-only publication and validates evidence bytes.

The assembler selects eligible updates and additions, retains approved versions for pending updates, excludes pending new incidents and fails closed on conflicting shared dependencies or explicit rejection, dispute, retraction or disappearance of an existing incident. Legacy dataset-wide reviews cannot be silently converted. No source or research proposal grants approval.

Production baseline approval inputs and retained evidence bytes are not present in the checked-in public snapshot. Do not reconstruct approvals from public JSON. A maintainer must supply protected release inputs and evidence before enabling automated publication. External identity ledger revocations are not yet integrated; do not publish through this path when an identity correction is pending. Scheduled orchestration and reviewed withdrawal remain outstanding.
