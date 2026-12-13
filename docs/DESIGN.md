# Design

## v0.1 daily overview

The home view is the daily brief. It places disclosures and reviewed developments together, with source dates, archived coverage and a six month disclosure count beside them. The shared navigation opens incidents, the interactive map, trends, coverage, briefings and help. Older explorer links keep their filters. On mobile, all navigation links remain discoverable and the brief leads with records and evidence.

The app uses midnight navy (`#0a121e`), raised panels (`#101b29`), pale text and cyan (`#8cdef3`) for actionable links and documented geography. Amber marks caveats. The compact outline is derived from the Australia and New Zealand polygons in the existing Natural Earth asset. It depicts geography without implying the location of an incident. Country links filter by documented affected geography.

An exactly dated disclosure contributes to the 30 day count and calendar trend. A dash in the trend identifies months with no exactly dated records in the current snapshot. A dated source after disclosure is shown as follow-up evidence. The material developments list requires an explicitly classified and confirmed claim with dated source evidence. Snapshot build date and source publication date are labelled separately.

The incident inspector and share pages use the same three rows for data exposure, attack method and attribution. An active claim appears in a row only when the editor chooses the corresponding subject (`data exposure`, `attack method` or `attribution`). Rows without a claim say there is no separate reviewed finding in the snapshot. General reviewed claims remain visible with their evidence. The UI does not infer attribution from geography or an attack method from the incident type.

The current dark visual system is provisional. Reassess branding and colour alongside the app-first direction in [APP-EXPERIENCE.md](APP-EXPERIENCE.md); retain the evidence-first principles. Coverage is not risk; do not imply attack origins from markers. Provide text alternatives, keyboard access, responsive layouts, reduced motion and sufficient contrast. Validate against WCAG 2.2 AA and test performance on representative devices. The current canvas and indicative boundaries need further work before release. See PRODUCT.md for the existing experience and detailed limitations.

Both snapshot modes provide a keyboard-visible link to the incident explorer. The map is a labelled group containing interactive map controls; country and region selectors provide an alternative to selecting shapes on the globe. This is not a substitute for a screen-reader and full accessibility audit.

## Timeline inspiration

A user-supplied December 2026 incident infographic suggests a compact, scan-friendly timeline: align disclosure dates, affected organisations, service disruption intervals and current status, with a text legend and explicit indicators for unknown, ongoing and unconfirmed information. Separate service disruption, reported data access and precautionary action rather than treating them as the same impact. Give each item a direct path to evidence, a dated as-of label and an accessible list or table equivalent. Explore a responsive implementation when source-backed status and interval observations exist; never infer downtime, totals, incident identity or current status from the reference image. The graphic is inspiration only; do not reuse its logos or visual assets without permission.
