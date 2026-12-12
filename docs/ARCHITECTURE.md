# Architecture

The existing site is a static, single-file build: Python embeds the prototype HTML, CSS, JavaScript, D3 and JSON. It is retained as a reference and is not the target production architecture. The flattened pilot data is not a canonical incident registry.

Target: a single React, strict TypeScript and Vite package, MapLibre for geography, CSS modules and tokens, and deterministic offline TypeScript ingestion. Browser code reads validated, versioned public projections; it must never import ingestion code. A source adapter discovers evidence, reconciliation preserves source IDs and conflicts, and publication validates reviewed canonical records before writing immutable data assets and a manifest. Start with a compact ANZ dataset and lazy evidence, not premature partitions. No service or AI dependency is required.

Host static build output on Vercel. Verify Git integration and author requirements with the actual repository and plan before relying on bot commits. GitHub-generated commits do not necessarily trigger other workflows; if Git integration cannot deploy them, use an explicitly authorised Vercel deployment workflow with protected secrets and least privilege. Never deploy during bootstrap without authorisation.

## Migration state (December 2026)

A React/Vite preview is now present alongside the retained prototype. It reads a separately loaded pilot JSON copy and uses a runtime schema for the preview shape. `scripts/sync-pilot.mjs` regenerates both the data copy and the linked historical prototype from the original sources. This is a transitional preview, not the versioned canonical publication pipeline; the legacy prototype, pilot data and new preview must not be treated as production-ready. The React view includes snapshot-relative time and sector filters, a monthly count and URL-addressable selection. It has a lazy-loaded MapLibre globe with global country selection and preliminary NZ regional navigation. Country-only records are not assigned to regions. Preliminary Australian state boundaries are available; incident markers, clusters and production geometry verification remain. Pilot and canonical schemas can be checked locally; an offline VCDB review indexer and a dry-run-first local publication command exist. Automated retrieval, authenticated review, scheduled publication and deployment remain unimplemented.





## Snapshot reader

The shell reads `public/data/manifest.json`. The checked-in exact pilot marker selects the explicitly labelled prototype; missing, malformed or unverifiable manifests fail closed. A publication manifest points to content-hashed index and detail JSON. The browser checks schema, SHA-256 asset names and the semantic dataset version, loads the index after the shell, and loads details only on incident selection. These hashes detect corruption, not an untrusted publisher or host. The reader currently accepts AU/NZ coverage only. Country filters use documented affected geography, and period filters exclude imprecise dates with an explicit explanation. The published monthly disclosure chart shares the list filters and excludes uncertain dates. The 16 named NZ map regions filter published records only where an affected-region association is explicit; the map’s outside-region category remains unsupported. The eight Australian state and mainland territory filters likewise require explicit affected-region associations; the grouped Other Territories category remains unsupported. Published sector filters and counts use evidence-linked victim and downstream party classifications; richer trends and incident markers remain unimplemented. No ingestion module is imported by the browser.

Vercel response headers are specified in `vercel.json`; the main shell and legacy prototype have separate CSPs because the historical HTML embeds scripts. Local browser tests simulate those headers, not Vercel routing. Verify deployed headers and interactions before release.

Published incident details render source-linked claims, party roles, geographic association types and impact observations from the lazy detail asset. Unknown values stay unknown; geographic roles are not converted into intrusion locations. Evidence links point to the corresponding source list. Build-time incident pages include static titles, descriptions, Open Graph text and evidence links for verified published snapshot assets.

The shared disclosure-period selector supports snapshot-relative windows and URL-addressable calendar years. Calendar years are bounded by the snapshot cutoff; published records with imprecise dates remain outside period views. The published feed sorts exact disclosure dates newest first and places uncertain dates afterward without assigning them a date.

## Incident links and filter recovery

Both the pilot and published views provide a link for the selected incident that opens all geographies and all dates, without carrying an unrelated search or region filter. A pilot link explicitly includes non-confirmed records when needed; the record retains its claim label. If an existing selected incident is hidden by the current filters, a notice offers to show it by resetting those filters. Navigation remains in browser history. Pilot links use query URLs. Published links lead to build-time static pages with crawler-readable titles, descriptions and Open Graph text; they point to the current build rather than an immutable snapshot. Pages contain source links, disclosure and snapshot context and a route back to the explorer. The build generates none for the pilot and fails if published assets fail validation. Rebuild after publishing a snapshot. Claims, parties, geographic associations and impact observations on static pages link to their specific source references. Known dates can now link to field-specific evidence; older snapshots without it display an explicit missing-source notice. Absolute canonical URLs, Open Graph images, immutable snapshot permalinks and deployed Vercel routing/header verification remain outstanding.

## Regional asset loading

The map initially loads the world geometry and requests an Australian or New Zealand regional asset only when that country is selected, retaining it for subsequent switches. The default Australian view loads the Australian asset, while the global view loads neither. Country and region selectors remain available if a map asset fails. The measured gzip asset sizes are documented in GEOGRAPHY-SOURCES.md; device-level performance and production transfer compression remain to be measured.

The Australian display layer has a known intersection warning; it is preliminary and must not be treated as legally accurate or production-validated. Ambiguous multi-region clicks are not selected automatically; users can select a region with the controls. See GEOGRAPHY-SOURCES.md for the audit and limitations.
