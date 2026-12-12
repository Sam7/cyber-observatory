# Cyber Observatory

A research prototype for an evidence-led public cyber incident observatory, initially focused on Australia and New Zealand. It is not production-ready or a complete incident register. The 11 manually curated pilot records and their status labels have not been independently audited; two Woolworths records may describe related events. They must not be promoted as production data without evidence and identity review. Geographic markers in the original globe are indicative organisation cities, not intrusion locations.

## Local development

Use Node.js 24 LTS or newer compatible LTS, then run:

```sh
npm ci
npm run dev
npm run check
npm run test:e2e
```

Install the browser for the separate end-to-end suite with `npx playwright install chromium`. `npm run build` creates static output in `dist`; `npm run preview` serves that output locally. The checked-in pilot manifest selects a copied pilot dataset after the shell; a locally published snapshot instead loads a validated index and on-demand evidence as described in [data guidance](docs/DATA.md). Missing or invalid publication assets fail closed. For the pilot, `predev` and `prebuild` regenerate that copy and the linked legacy globe from the preserved prototype source. The React preview includes snapshot-relative time and sector filters, a monthly pilot breakdown and URL-addressable selection. The MapLibre globe supports mapped-country selection, including a keyboard-accessible selector; unmonitored countries are explicitly labelled. Preliminary NZ regional navigation is available; incident geography is not assigned to regions without evidence. Australian state boundaries, incident markers and production-grade geometry validation remain. The original remains accessible through the link in the preview.

`npm run check` runs lint, typecheck, unit tests, structural pilot-data validation and build. `npm run data:validate -- --canonical path/to/file.json` validates a canonical file; neither schema validation nor a passing check verifies source claims or authorises publication. `npm run data:review` validates and stages the local research bundle in memory and prints a summary; it never approves or publishes records. `npm run data:reconcile` reports identity decisions and unresolved observations against the canonical research draft. `npm run data:evidence:check` audits local retained evidence where an evidence directory exists. A local VCDB archive can be indexed for review with `npm run data:ingest`; see [backfill methodology](docs/VCDB-BACKFILL.md). `npm run data:report` shows separate source and canonical-draft accounting without counting unreviewed records as published incidents. `npm run data:publish` provides a dry-run-first local writer for explicitly reviewed inputs; see [data guidance](docs/DATA.md). `npm run data:compare -- <previous-directory> <candidate-directory>` checks two local snapshots and reports identity-level differences without writing. Automated network ingestion and scheduled publication are not yet implemented. The existing Python scripts require Python 3 and are retained for historical reference. Their discovery adapter is not production-safe and should not be scheduled: its redirects are not host-restricted. No automated publication or deployment is configured. The old Pages workflow was replaced with read-only CI; no deployment has been performed.

## Project guidance

Read [AGENTS.md](AGENTS.md), [TASKS.md](TASKS.md), [product](docs/PRODUCT.md), [architecture](docs/ARCHITECTURE.md), [data](docs/DATA.md), [design](docs/DESIGN.md), [source inventory](docs/SOURCES.md), and [Codex harness](docs/CODEX.md). [THIRD_PARTY.md](THIRD_PARTY.md) records prototype asset notices. Software licensing remains an owner decision; source data and third-party asset rights are separate. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).







