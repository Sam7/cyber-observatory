# Daily intelligence cycle

One scheduled GitHub workflow at 17:19 UTC collects, resolves source leads, refreshes research packets, audits and checks the deployed snapshot. Older workflows remain manual recovery tools; do not run them concurrently. The ChatGPT schedule runs at 07:30 Australia/Melbourne, reads the current main queue and persisted source leads, checks workflow health, researches new and existing incidents and submits a data-only research PR. Continue with valid inputs on partial collection failure. Do not claim publication from a proposal.

## Acceptance and release

No automatic factual acceptance is enabled. Source-specific extraction and rights policies need reviewed evidence and measured precision before unattended approval. In particular, a government privacy notice is not necessarily a cyber incident and a news feed title is not evidence of incident identity. Maintainers must review new incidents, identity, evidence and rights. Use research:prepare and research:reconcile for reviewed materialisation; preserve receipts and explicitly approve incident versions using incident-v1 fingerprints.

Recover the original protected baseline and evidence bytes or independently re-review the published incidents. Keep private evidence and approval inputs outside the public repository. The release-cycle script connects incremental assembly to the existing verified writer:

node scripts/release-cycle.mjs /protected/baseline.json /protected/draft.json /protected/evidence public/data

Dry run is default. After review, append --execute, inspect the changed public assets and manifest, submit a normal publication PR, and verify the hosted release after deployment. Preserve the exact approved release input for the next baseline. Do not run if a correction, revocation or withdrawal is pending. The existing writer rejects non-additive changes. This script does not authenticate reviewers or deploy. Do not enable unattended release until protected inputs and correction controls exist.

## Research schedule

Use docs/RESEARCH_AGENT.md and docs/RESEARCH_INTAKE.md as authoritative contracts. Prioritize new ANZ incidents and material developments, then unresolved identities and historical gaps. Check open PRs, verify primary source URLs and content directly, never invent evidence or dates, and report collection age, submitted proposals, validation status, pending reviews and actual published count separately. No merge or approval authority. A daily run should not wait indefinitely for a missing workflow; report the failure and use valid inputs.
