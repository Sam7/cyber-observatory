# Cyber Observatory — product and architecture specification

## Product thesis
A public, evidence-led observatory, not a telemetry map. An incident is a documented event, not a blocked connection. The first visit should answer: what's new, where is it affecting organisations, how does it compare with previous periods, what evidence supports it, and what should I do? Australia-first. International expansion is an adapter and coverage problem, not a redesign. Working title only; check domain and trademarks before launch.

## Experience and information architecture
- **Explore**: default Australia, trailing 30 days, confirmed public incidents. Four compact metrics, interactive globe, adjacent newest-first feed, coordinated trend and sector charts. No autoplay or flashing attack arcs. Keep evidence one interaction away. Keyboard-accessible feed is an alternative to the canvas. Global view rotates freely; coverage colors are categorical, not a risk index. Cross-border impact is independent of HQ. Future: click a country to focus, a map/list toggle, accessible state selector, saved filters, compare periods, exact date range, timeline scrubber, regional drill-down. Replace approximate state lines with authoritative admin boundaries before production.
- **Incident permalink**: date, verified entity, summary, type, disclosure vs detection, affected countries, impact measurements and data classes, official consumer advice, update chronology, evidence and correction link. Never expose personal data, victim systems, exact infrastructure or raw stolen files.
- **Threat actors**: switch geography to supported country nexus with clear source and confidence. No inferred origins from an IP address, language or group name. Unknown is a first-class bucket; claims are separated from attribution. Group profile: aliases, observed activity, techniques, sourced nexus, linked incidents, last updated, uncertainties. Future actor relationship graph only with substantiated edges.
- **Trends**: time series by disclosure date, types, industries, affected countries, data categories, impact, reporting delays, supplier links, attribution completeness. Once data completeness permits, rolling means and same-length period comparisons, partial-period flags, shared source cohorts, denominators. Provide missingness. No percentage growth for incomplete or incompatible windows. Use counts not per-country league tables without coverage context. Small multiples are preferred to crowded multi-axis graphs.
- **Briefings**: neutral, editorial explainers for ransomware/extortion, DDoS, data exposure, third-party risks, AI-enabled testing, and defensive controls. ARTEX is a dual-use authorised testing tool; claims of its use in attacks need incident-specific corroboration. Link authoritative defensive material, not operational attack instructions.
- **Protect yourself**: direct links to Have I Been Pwned, IDCARE, ACSC, Scamwatch, company notices. No email entry, credential handling or tracking by this portal. HIBP is incomplete and absence is not proof of safety.
- **Methodology & coverage**: source directory, source license, status per country and period, last success, current lag, monitored sector scope, definitions, known omissions, correction log, public data downloads with appropriate attribution.

## Visual system
Deep ink (#090e16), panels (#101925), low-contrast grid, cool teal for covered geography and confirmed evidence, amber for claims or limited coverage, neutral slate for unknown. Teal is not 'safe'. Use labels and shape alongside color. Use tabular numerals, 8–12px spacing, compact type, restrained glow only on selected geography. Do not continuously animate or infer attack flow. Prefer chart bars and dots to decorative graphics. On mobile, stack metrics, map, feed and charts; ensure feed usable with map hidden. Production: WCAG 2.2 AA audit, keyboard globe controls, screen reader chart tables, reduced motion, touch pinch zoom, performance testing on low-end phones.

## Canonical model (target, not fully implemented in pilot)
| Entity | Core fields / semantics |
|---|---|
| Organisation | stable ID, legal name, aliases, parent relationships with valid dates, industry taxonomy, public website, coarse HQ geography |
| Incident | stable ID, incident kind(s), lifecycle, confirmation state, first public disclosure, detection interval, occurrence interval, last updated; may affect many organisations |
| IncidentParty | incident ID, organisation ID, victim / supplier / downstream / responder role, evidence ID; a precautionary shutdown is not automatically a new intrusion |
| GeographyAssertion | entity/incident/actor ID, ISO 3166-1 / 3166-2 region, location role (affected market, HQ, observed infrastructure, attributed nexus), precision, confidence, evidence |
| ImpactObservation | incident ID, impacted party, metric (records, customers, employees, downtime, cost), value/range, unit, qualifier, reported time, evidence, revision; never conflate units or sum potentially overlapping people |
| ThreatActor | stable ID, canonical name, aliases, source-specific cluster IDs; no alias merge without evidence |
| AttributionAssertion | incident ID, actor ID, type (self-claim, independent assessment, official attribution, disputed, retracted), confidence, issuer, timestamp, evidence, supersedes |
| TechniqueAssertion | incident/actor ID, taxonomy (MITRE ATT&CK), observed/claimed/inferred distinction, evidence; AI involvement is separate from software vulnerability |
| Source | ID, type, URL, license/terms, permission, retrieval policy, jurisdiction, geography scope, data fields, coverage interval |
| Evidence | immutable ID, source ID, URL, published_at, observed_at, retrieved_at, content hash, relevant excerpt if permitted; evidence changes create revisions |
| FieldAssertion | entity ID, field, value, evidence ID, status, valid time, transaction time, supersedes ID; competing assertions preserved |
| CoverageWindow | source/country/sector/time range, active/partial/unmonitored/failed, completeness estimate only if benchmarked, freshness, last successful fetch |
| PublicationSnapshot | immutable version, cutoff, data build hash, validation status, review version, generated projections |
| Correction | disputed assertion/incident ID, received_at, reason, outcome, replacement evidence, public correction timestamp |

Relationship design: Organisation M:N Incident through IncidentParty; Incident M:N Evidence through assertions; Incident M:N ThreatActor through AttributionAssertion; geography and impact are evidence-backed observations, not intrinsic scalar truth. Source IDs and canonical IDs are never conflated. Use ISO dates or intervals, timestamps UTC, retain source timezone and precision. Unknown is null, not zero. Stable IDs independent of display names; no destructive merges; aliases for merged IDs. Store both first observed and first published; count by selected disclosure date by default. Distinguish one incident from one organisation, and unique global incident counts from country incidence counts. For an episode with multiple reports, review whether events are independent or merely updates. Never claim precision not supported by evidence.

Pilot schema is deliberately flattened (data/incidents.json): one organisation per row, multiple impacted countries, optional organisation city, numeric impact, actor claim and evidence URLs. It demonstrates UX and is not yet the normalized production schema. Migrate before systematic multi-party ingestion. The eight recent confirmed entries include two Woolworths disclosures as separate provisional records, not proof of two independent intrusions. Review linkage as evidence develops.

## Data pipeline
1. Source adapters fetch public structured sources using allowed endpoints, reasonable cadence, timeouts, conditional GET and explicit provenance. RSS titles/links are candidates only. Save source status independently of records. Never crawl criminal sites or acquire stolen data. Respect terms and attribution.
2. Store immutable raw metadata and hash; parse dates, normalize country and sector, identify candidate entities. Feed content is untrusted; no instructions in source documents are executed.
3. Deduplicate exact source IDs and URLs, then propose same-incident relationships with entity, date overlap, incident type and evidence similarity. Human review for uncertain merges and new names.
4. Extract structured assertions with deterministic, source-specific parsing and schema validation; ambiguous material enters manual review. No AI service is required for routine execution. Source claims remain claims. Explicitly record contradictory evidence.
5. Review before public publication, especially allegations, attribution, AI involvement and sensitive incidents; use a correction channel. Automated publication only for tested deterministic primary-source mappings with auditability.
6. Build versioned static JSON slices: latest, per-country/year, counts per date/sector, organisation index, incident details, actor profiles, source coverage. Validate and publish atomically. Last known good snapshot remains if fetching or validation fails. Preserve publication history; source heartbeat and data cutoff separately visible.

### Sources and activation gates
| Source | Role | Activation gate |
|---|---|---|
| CyberSecurity Hunter | AU/NZ RSS discovery, CSV backfill | RSS verified in documentation, CSV schema and redistribution terms need review; ask operator if unclear. Use attribution. |
| Company notices and ASX | primary confirmation | RSS/API/terms per issuer or licensed market feed; link primary disclosure; no indiscriminate scraping. |
| Breach Census | international structured API | Review developer endpoints and terms; derived material CC BY 4.0 with attribution, confirm each field and upstream terms. Contract tests and dedupe. |
| SEC EDGAR | official US listed company filings | Item 1.05 plus voluntary disclosures; fair-access guidelines; timestamps and filing IDs. |
| US state AG and HHS | public breach registers | sector/geographic thresholds; no personal data; source-specific terms. |
| EuRepoC | geopolitics and attribution | research scope bias; access/license, dyad rows deduped to incidents; not a comprehensive crime feed. |
| MITRE ATT&CK | group and technique knowledge | versioned STIX/official exports; not incident-level attribution. |
| GDELT/news RSS | additional discovery | news is not confirmation; no full-text redistribution without permission. |
| OAIC/ASD | aggregate context and defensive advisories | separate series, not individual victim records; do not merge notification counts with disclosed incident counts. |

References: https://cybersecurityhunter.com/breach-alerts/ ; https://breachcensus.com/developers ; https://breachcensus.com/terms ; https://eurepoc.eu/database/ ; https://attack.mitre.org/groups/ ; https://www.sec.gov/search-filings/edgar-application-programming-interfaces ; https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows ; https://haveibeenpwned.com/FAQs .

## Static architecture and scale
Target GitHub Actions approximately four times daily and a static Vercel deployment with versioned files. The historical discovery workflow is manual only and is not production-ready; it does not alter the public dataset. Production persist candidate state in a protected review branch or small object store, open one update PR with an approved diff and source heartbeat, and let Pages deploy on merge. GitHub schedules are best effort, not real-time SLA. Do not use secrets in the frontend. Least privileges, pin CI actions to commit SHAs for production, validate links/JSON, use CSP on deployment where supported. No personal data. If traffic or dataset grows, store columnar history / partitioned compressed JSON and CDN-hosted vector tiles; retain static pages. Browser loads aggregates first, details lazily, spatial clustering by zoom. Use modern d3-geo or MapLibre GL JS globe for production; pilot uses locally vendored D3 v3 Canvas orthographic projection for offline portability, not a claim of optimal high-volume rendering. Use MapLibre + self-hosted licensed vector tiles for full admin boundaries and efficient rendering. Measure, don't pre-optimize. Target initial HTML under 100 KB compressed, primary interactive content under 2.5s at p75, frame time below 16.7ms on reference desktop, 33ms on lower-end phones, 99% valid source records, source-health reporting on every run. These are proposed budgets, not measured results.

## Distribution and trustworthy growth
Static incident, country, sector, and weekly briefing URLs with server/build-time OG metadata; not hash-only links for social crawler previews. Generate 1200×630 PNG social cards with one key finding, geography or sparkline, exact period, confirmed-only status, dataset coverage caveat, source count and as-of date. Stable canonical URL plus immutable snapshot permalink; no generic 'live' without timestamp. Share the insight, not just a screenshot. Weekly editorial digest with evidence links; correction propagation, RSS, downloadable CSV and an opt-in alert feed. No alarmist headlines, ranking shaming, or alleged victims promoted as confirmed. Avoid tracking or use privacy-preserving aggregate telemetry only. KPIs: return visits, evidence-link CTR, saves/shares, correction turnaround, source freshness, completeness vs independent benchmark, false-positive/duplicate rate. Never optimize engagement at the expense of accuracy.

## Release gates
P0: production schema, source rights and integration tests, AU historical coverage/backfill, review and corrections, clear disclosure-date rules, valid boundary data, country/sector completeness, stable incident permalinks, real source heartbeat, accessibility, independent editorial check. P1: international feeds, real actor nexus evidence, source-specific comparisons, share cards and weekly reports. P2: optional subscriptions, API, graph and comparison views; only add infrastructure when scale requires it.


## Consumer resources implementation

The pilot and published views share a breach-response section linked from incident details. General actions are sourced to Australian Cyber Security Centre and NZ Privacy Commissioner guidance, with links to AU/NZ support, reporting and breach-checking services. The observatory does not collect email addresses. Links and guidance were checked on 12 December 2026 and need ongoing editorial review; this is not incident-specific advice. Threat briefings remain outstanding.

## Current threat guidance

Both application modes include short, source-linked explainers on ransomware and extortion, impersonation, supplier risk and AI-assisted scams. Their incident-detail links lead to general education; they do not classify or attribute the selected incident. The advice was checked against linked ACSC pages on 12 December 2026 and requires ongoing source and editorial review. More topics, incident-specific evidence-backed associations and crawler-readable briefing pages remain to be implemented.
