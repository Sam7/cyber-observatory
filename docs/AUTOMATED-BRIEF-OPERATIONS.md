# Automated daily brief operations

Today renders from the validated incident snapshot plus official notices. Its seven- and 30-day windows use the Australia/Sydney calendar and preserve dates as recorded at the source. An older incident can appear as a recent development. An update never increases disclosure counts. Trend grouping uses exact disclosure dates, and weeks start on Monday. The known dates in a selected archive do not measure changes in attack incidence or disclosure latency. The ChatGPT research schedule can submit proposals independently. The brief renders without it.

## Public notices delivery

The app can use the bundled `public/data/source-leads.json` immediately. It labels collection dates and keeps notices separate from confirmed cases. The GitHub intelligence cycle continues to populate repository research inputs. Live notices use Vercel Cron, Vercel Functions and a private Vercel Blob store connected to the production project. No second hosting service or scheduled application deployments are involved.

Connect a **private** Vercel Blob store in the project's **Storage** tab. Vercel supplies the store credentials to Functions. Set a strong, randomly generated production `CRON_SECRET` in Vercel so only authenticated refreshes can run. Vercel Cron invokes `/api/refresh-feeds` daily beginning at 18:00 UTC, with Hobby execution inside the scheduled hour. The same-origin URL `/feeds/notices/manifest.json` provides the public summary. The function exposes only validated JSON in the two allowlisted feed prefixes. Source fetches have bounded retries. A failed source keeps its last successful date and records while its health is marked degraded. A Blob failure leaves the prior manifest in place.

Vercel Blob retains immutable assets named by their SHA-256. The schedule writes the payload before conditionally replacing its manifest with the previous ETag. The browser validates the hash and schema. The manifest revalidates and allows at most a minute of CDN freshness, and immutable assets can be cached. Keep old blobs for the rollback and browser cache window. Keep raw evidence, Radar responses, research receipts and credentials outside the public feed paths.

For first hosted verification, record the current Vercel deployment ID. Run the authenticated production cron route once or observe the daily run. Verify the live notice manifest and source dates advance with the deployment ID unchanged. Exercise a degraded refresh with an isolated store or fixture source. Confirm the healthy source advances, the failed source keeps its prior records, and Today reports the status. Never deliberately label a healthy production source as failed.

## Reviewed developments

Newly built incident indexes include a `developments` array of dated, explicitly classified confirmed claims, with stable IDs and evidence summaries. Older indexes may carry only `latestDevelopment`; the morning brief describes that fallback as the number of incidents with a reviewed update. The browser and static publication tools validate the multi-event projection against details. Deploy the updated reader with any new index because older strict readers reject the additional field. Keep the existing protected baseline and reviewer process for canonical updates. The existing additive writer covers a reviewed claim with new evidence. Replacing prior facts, withdrawals and publishing disputed propositions need an explicitly reviewed policy change.

## Threat Activity preview

Threat Activity can read a separate `VITE_THREAT_ACTIVITY_URL` manifest if configured. The manifest uses `{ "version": 1, "sha256": "…" }` and the corresponding `activity-<sha256>.json` file. The schema accepts only per-country HTTP DDoS mitigated-request shares, individually labelled by origin or billing-country target, for exact seven- or 30-day UTC windows. The app shows missing windows explicitly. The map presents percentages, and the ranked table is usable without WebGL. Production publisher configuration, metric and rights approval, and a retained last-good provider history are separate release gates. Keep the environment variable unset until the public projection is approved. The 364-day private diagnostic is a separate manual run and never selects a public window.

The Vercel job can produce the seven-day HTTP DDoS target billing-country distribution after production has both `OBSERVATORY_RADAR_PUBLIC=true` and a Radar token in the production `CLOUDFLARE_RADAR_API_TOKEN` variable. The project owner approved noncommercial CC BY-NC 4.0 use. The projector checks the exact start, the last 15-minute UTC bucket, supported normalization and ISO country codes. Target shares describe Cloudflare-observed mitigated request activity for zones with available billing geography. The public endpoint is `/feeds/activity/manifest.json`. A failed provider read keeps the previous verified activity release. The UI labels stale data and links Cloudflare's methodology and license. Never copy the write token to a Vite-prefixed variable.

Validate an independently reviewed aggregate offline using `node scripts/stage-threat-activity.mjs reviewed.json /private/staging`. The 364-day diagnostic remains a separate private job.

## Local release checks

Run `npm ci`, `npm run check`, and `npm run test:e2e` on Node 24. Browser tests save the relief and vector treatments at desktop and mobile sizes and exercise transitions back to the incident map without a Radar feed. Measure touch interaction and rendering on a real mid-range phone before calling globe performance verified. A code or canonical asset release still requires the normal reviewed `main` merge and live smoke. The static site never requires generation of prose at a scheduled time.

To exercise independent feeds with intercepted fixture assets, set `VITE_OFFICIAL_NOTICES_URL=/fixture/notices/` and `VITE_THREAT_ACTIVITY_URL=/fixture/activity/` for the local build and Playwright process. Run `npm run build` and `npm run test:e2e -- tests/e2e/independent-projections.spec.ts`. Clear both variables afterward and rebuild before normal release testing.
