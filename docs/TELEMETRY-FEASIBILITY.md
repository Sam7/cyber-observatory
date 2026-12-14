# TEL-001 — Radar feasibility (in progress)

This is a read-only experiment, not an approved ingestion source. See issue #44. No incident or public data changes.

## Run
Set repository Actions secret CLOUDFLARE_RADAR_API_TOKEN. After the manual workflow is registered on the default branch, run Radar feasibility from Actions. Alternatively run node scripts/probe-radar.mjs with the token in the environment (never command arguments). The probe uses fixed HTTPS endpoints, rejects redirects, bounds each request to 20 seconds and 2 MB, paces requests and stops on authorization or rate limiting. It emits structural metadata and response hashes only. No raw response retention or publication.

## Matrix
WAF, HTTP DDoS, network layer: target/origin distributions, pairs and time series; 1/7/30/90/364/365 day explicit windows, plus AU/NZ time series probes. The location filter is not assumed to mean destination. Compare returned date range against requested interval; provider floors dates to 15 minutes and end is inclusive. Exact daily boundaries need verification. Network magnitude and normalization defaults must be verified before use. Top lists may be truncated; missing is not zero.

## Documentation evidence
- https://developers.cloudflare.com/api/radar/attacks/layer7/top/locations/methods/target/ — target is billing country, not server location.
- https://developers.cloudflare.com/api/radar/attacks/layer7/top/methods/attacks/ — pairs are shares; requests and affected zones differ.
- https://developers.cloudflare.com/api/radar/attacks/layer3/top/methods/attacks/ — bytes and mitigated attacks are different magnitude choices.
- https://developers.cloudflare.com/radar/ — review terms and attribution before storing or redistributing data. Non-commercial license is a constraint, not blanket approval.
- https://developers.cloudflare.com/radar/get-started/first-request/ — token setup; endpoint permission labels may differ from setup guide; test actual token rather than broadening permissions preemptively.

## Outstanding gates
Authenticated execution, actual values and denominator verification, explicit magnitude/filter tests, AU/NZ target scope, revisions, historical availability, rate limits, permitted fixtures, redistribution and owner approval remain outstanding. Structural probe success is not a go decision. Do not enable scheduled collection or publish data until these are resolved. No city-level inference or actor attribution from traffic origin.

## First live run (2026-12-14)
[Run 49225812666](https://github.com/Sam7/cyber-observatory/actions/runs/49225812666): 78/78 HTTP 200, 200033 bytes, 239.109 seconds summed request latency. 45 populated top responses (five rows each), nine empty, 24 nested time-series envelopes. All WAF pairs empty; DDoS pairs populated. Annual origin gaps and weekly alignment observed. Authentication passed; production gate remains open.

## Second probe
The current script replaces the broad matrix with a fixed seven-day coverage experiment: explicit 5/50/250 limits, pair direction and AU/NZ location filters, network magnitude choices, explicit network series direction, nested numeric/timestamp counts and repeated target query. Location filters on pairs are exploratory, not assumed to select destinations; limitDirection controls per-location cap, not filter direction. Diagnostics expose only aggregate structural counts and AU/NZ presence flags, not actual provider values. Compare repeated response hashes cautiously because metadata can change. Actual values, denominators, licensing and owner approval remain separate gates. Layer 7 destination time series is not established. Do not publish or start TEL-002 on structural success alone.
