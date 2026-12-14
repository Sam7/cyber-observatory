# Organisation branding — discovery increment

Only Wikidata, Wikimedia Commons and explicitly curated public GitHub catalogues are in scope. No commercial logo APIs, arbitrary websites or browser-side requests.

## First increment

Run Node 24 with installed project dependencies:

    node scripts/discover-organisation-logos.mjs --limit=10 > /tmp/organisation-logos.json

The command reads the published index, deduplicates stable organisation IDs, and queries Wikidata search and P154 statements, then Commons image metadata. It writes a candidate report to stdout only. The limit is capped at 25. Network failures are recorded and produce a nonzero exit code. No assets are downloaded, no canonical records or approvals are changed, and no candidate is published. Metadata including artist HTML is untrusted and must not be rendered as markup. A name match is not identity approval. The report measures candidate availability, not usable logo coverage.

## Remaining gates

1. Add resumable lookup state, pacing, request budgets and independently reviewed QID mappings. Verify source usage policies and identify the client with contact information before scheduling.
2. Add pinned catalogue adapters for Simple Icons, gilbarbara/logos and VectorLogoZone after checking their metadata and asset-specific rights. Do not infer redistribution rights from a repository licence.
3. Add reviewed identity and rights decisions, safe offline rasterisation, content hashes and attribution. Reject ambiguous identities and unknown rights.
4. Publish an independent registry restricted to approved public organisation IDs. Do not alter incident approval fingerprints. Render local assets with initials fallback.
5. Integrate bounded incremental collection into the daily workflow only after live coverage and security tests. Preserve last good assets and report degraded collection.

The initial increment is intentionally manual and read-only. The candidate report is not evidence of an incident or a verified association.

## Second increment: pinned GitHub catalogue

The same manual command now loads Simple Icons once at an explicit commit and indexes exact titles and `aliases.aka`. It retains collisions, declared asset licence metadata and upstream source strings as untrusted provenance only; it never follows those URLs. Report version 2 adds `catalogueCandidates`, `withCatalogueCandidates` and `catalogueError`. A failed catalogue does not prevent Wikimedia discovery, and vice versa. No icon path is guessed: asset selection and verification remain a later gate. Additional catalogues and shared identity/rights approval remain outstanding.
