# App experience direction

Status: working direction, 13 December 2026. Based on an independent Sol review of the current repository and the public references below. The existing design refresh is provisional; the product name, logo and colours remain open. This plan does not approve incident data or change release gates.

## Questions people come to answer

- **A person or organisation named in a disclosure:** What happened, am I affected, what is established or still unknown, where is the original notice, and what should I do next?
- **A researcher or journalist:** Which incidents match a geography, sector and period, what evidence supports each assertion, what has changed, and can I share the same view?
- **A policy or security analyst:** What does the available dataset actually cover, how fresh are its sources, what can be compared, and what is missing?
- **A member of the public:** How do I distinguish an incident from an allegation and find trusted, practical help without giving this site my personal information?

## Product model

Build an interactive **observatory application**, not an anchor-linked sequence of long page sections. Explore, Trends and Coverage are distinct URL-addressable views; Briefings and Get help are directly reachable secondary views. The default Explore workspace should immediately expose the current scope, results and source-backed inspection. Snapshot date, coverage limitations and the difference between pilot and published data stay visible without obstructing work.

Use one shared state for affected geography, disclosure period, sector, search and selected incident. The map, list, counts and evidence inspector derive from that state. Panning the map changes the camera, not the filter; explicit country or region selection changes the shared geography. Preserve the view and filters on refresh, share and browser back/forward. Existing static incident URLs remain useful independent entry points. Do not use a map to imply attack origin, safety, precise incident coordinates or unmonitored coverage.

At wide widths, pair a compact results list with the map and an evidence inspector when a record is selected. At intermediate widths, evidence may replace the map. On mobile, start with the list, offer a clear List/Map switch, and open evidence in a backable detail view that returns the user to the selected result. Filters must remain usable without WebGL. Use explicit unavailable, no-match and unknown states rather than zero-like placeholders. Keep source references next to the relevant assertions; expose the original notice, disclosure date, parties, scope, uncertainty and relevant public guidance close to the top of an incident.

Current progress: Incidents, Trends (`view=trends`) and Coverage (`view=coverage`) are separate URL-addressable views. Filters survive navigation and reload; published Trends and Coverage defer incident-detail loading until Incidents opens. Coverage describes only the current snapshot's scope and date, and explicitly labels source freshness and completeness as unavailable. Mobile Explore starts in List, with a List/Map switch that shares filters and stores the choice in `pane=map` for links, reload and browser history. A selected incident opens a focused mobile detail state in both pilot and published views. Returning via the on-screen control or browser history restores the filtered result and keyboard focus when that row remains available. Desktop retains the combined map/list workspace. Briefings and Get help still need their own app views; the shell and filters remain duplicated between pilot and published modes.

Trends must show their known-data denominator, time basis, source coverage and missingness. A table and text summary accompany any chart. Comparisons or percentages require compatible coverage and a defensible denominator. Coverage should expose what is monitored and when sources were last checked; avoid inventing freshness for the pilot.

## Brand and visual exploration

Do not assume the current dark teal palette or visual mark is the final identity. Test two complete directions with the same realistic desktop and mobile tasks:

1. **Editorial light:** warm-white surfaces, deep evergreen text, restrained sea-green selection, slate neutral categories and amber caveats. Emphasise legible tables and source provenance.
2. **Refined dark:** deep ink and teal continuity with more legible controls, quieter surfaces and clear separation between selection, geography and coverage.

Use semantic tokens for surface, text, focus, selection, unknown, claim and caution rather than binding meaning to a particular hue. Pair colour with text, shape and focus indicators. Compare dense incident rows, map overlays, evidence details, empty/error states and responsive controls for contrast and hierarchy before choosing. Cyber Observatory is a working name; naming and logo clearance remain open. The supplied December incident timeline is inspiration for compact, legible comparisons, not a source of incident facts or reusable artwork.

## Delivery and acceptance

1. **Shared Explore workspace:** remove the duplicated page shells in pilot and published modes while keeping their data contracts separate. URL-addressable views and shared filter/selection state; desktop list/map/inspector and mobile list/map/detail flows; preserve source links and current caveats.
2. **Coverage and Trends:** add navigable coverage information and analytical views with accessible tables, dated counts and missingness; only add comparative metrics where underlying coverage permits.
3. **Visual identity evaluation:** build and compare both palette directions against real tasks and sparse/long-content states, then document the chosen tokens and rationale. Do not treat a prototype palette as settled branding.
4. **Validation:** exercise filter → record → evidence → return with keyboard and mobile, browser history and direct links, map/list synchronization, unsupported or missing data, no WebGL, long text and narrow reflow. Inspect desktop and mobile screenshots, then conduct actual screen-reader, contrast, reduced-motion and user-task testing before release.

The existing app already has useful URL filters, selectors, MapLibre rendering and source-linked detail; reuse and improve them. The present pilot is incomplete, its geographic boundaries are preliminary, and the checked-in manifest does not represent an approved production dataset. No visual design can make missing or unreviewed evidence complete.

## Research references

- [USGS: map and event-list exploration](https://www.usgs.gov/news/featured-story/take-tour-earthquake-hazards-program-site)
- [Our World in Data: interactive chart, map and table design](https://ourworldindata.org/redesigning-our-interactive-data-visualizations)
- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [W3C: text alternatives for complex images](https://www.w3.org/WAI/tutorials/images/complex/)
- [UK Analysis Function: testing dashboard design and accessibility](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-testing-dashboards-for-design-and-accessibility/)
