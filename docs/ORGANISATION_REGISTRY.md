# Organisation identity directory

Read `data/generated/organisation-directory.json` before researching an incident. It is a generated lookup of existing stable IDs from the published snapshot and canonical research draft, not an independent canonical registry or a list of verified companies. Source labels distinguish published and draft membership. Existing incident parties continue to reference their original organisation IDs.

Regenerate with Node 24 and installed dependencies:

    node scripts/organisation-directory.mjs --write
    node scripts/organisation-directory.mjs --check

The default command prints the current projection without writing. Published names take precedence; other observed names for the same ID are lookup aliases, not independently verified legal names. Exact normalised names are search leads only. Distinct IDs are never merged by name. Ambiguous matches require evidence and review. Never assume a brand, parent or subsidiary is the same legal entity.

Research agents should read the directory and current draft, reuse existing IDs where the intake schema permits, and describe uncertain matches in existing unresolved-question fields. Do not edit this generated file or canonical data in a research PR. For missing logos, investigate Wikidata, Wikimedia Commons or public GitHub repositories only; record findings as unresolved research notes outside the incident proposal until a dedicated validated intake exists. Never attach unreviewed logos to published incidents.

Next gates: extract named VCDB leads with source provenance; add reviewed identity decisions and stable redirects; add evidence-linked brand relationships and dedicated logo proposal schema; validate and reconcile proposals; integrate regeneration into the daily workflow. No publication fingerprint or existing intake schema is changed by this increment.
