# Design

## Automated overview and globe

The daily overview derives date ranges, counts, linked developments, sector summaries and the official-notices rail from validated sources. Source health runs independently of the reviewed incident release. Weekly or monthly disclosure counts describe exactly dated records, with known gaps and no automatic growth headline. Explore keeps incident geography and Cloudflare activity in separate modes. The MapLibre globe has optional low-resolution Earth relief and an imagery-free style. See the [UX delivery plan](UX-DELIVERY-PLAN.md) and [operations notes](AUTOMATED-BRIEF-OPERATIONS.md).

## v0.1 daily overview

The home view is the daily brief. It places disclosures and reviewed developments together, with source dates, archived coverage and a six month disclosure count beside them. Archive search opens the Incidents view across both countries and all dates. Historical fallback rows have a separate label and the calendar chart gives way to a plain-language coverage statement when there is no dated data in its window. The shared navigation opens incidents, the interactive map, trends, coverage, briefings and help. Older explorer links keep their filters. On mobile, all navigation links remain discoverable and the brief leads with records and evidence.

The app uses midnight navy (`#0a121e`) and raised panels (`#101b29`). Muted orange identifies disclosure headings, violet identifies developments and trends, mint identifies evidence and the archive action, and cyan identifies the geographic view and keyboard focus. The colours are paired with labels. Caveats retain their own bordered treatment. The compact outline uses the existing Australia and New Zealand Natural Earth polygons, with distinct country colours and AU/NZ labels. It depicts geography without implying the location of an incident. Country links filter by documented affected geography.

An exactly dated disclosure contributes to the 30 day count and calendar trend. A dash in the trend identifies months with no exactly dated records in the current snapshot. A dated source after disclosure is shown as follow-up evidence. The material developments list requires an explicitly classified and confirmed claim with dated source evidence. Snapshot build date and source publication date are labelled separately.

The incident inspector and share pages use the same three rows for data exposure, attack method and attribution. An active claim appears in a row only when the editor chooses the corresponding subject (`data exposure`, `attack method` or `attribution`). Rows without a claim say there is no separate reviewed finding in the snapshot. General reviewed claims remain visible with their evidence. The UI does not infer attribution from geography or an attack method from the incident type.

The current dark visual system is provisional. Reassess branding and colour alongside the app-first direction in [APP-EXPERIENCE.md](APP-EXPERIENCE.md); retain the evidence-first principles. Coverage is not risk; do not imply attack origins from markers. Provide text alternatives, keyboard access, responsive layouts, reduced motion and sufficient contrast. Validate against WCAG 2.2 AA and test performance on representative devices. The current canvas and indicative boundaries need further work before release. See PRODUCT.md for the existing experience and detailed limitations.

Both snapshot modes provide a keyboard-visible link to the incident explorer. The map is a labelled group containing interactive map controls; country and region selectors provide an alternative to selecting shapes on the globe. This is not a substitute for a screen-reader and full accessibility audit.

Published Incidents gives the record list and evidence inspector the available width on desktop. Explore map opens the globe workspace with the same URL-backed filters. The published app loads MapLibre only when opening that pane. Selecting an incident from the map returns to the list and opens its evidence. Mobile retains the List/Map switch and focused incident pane.

## Timeline inspiration

A user-supplied December 2026 incident infographic suggests a compact, scan-friendly timeline: align disclosure dates, affected organisations, service disruption intervals and current status, with a text legend and explicit indicators for unknown, ongoing and unconfirmed information. Separate service disruption, reported data access and precautionary action rather than treating them as the same impact. Give each item a direct path to evidence, a dated as-of label and an accessible list or table equivalent. Explore a responsive implementation when source-backed status and interval observations exist; never infer downtime, totals, incident identity or current status from the reference image. The graphic is inspiration only; do not reuse its logos or visual assets without permission.
