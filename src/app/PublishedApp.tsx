import { DisclosureTrend } from '../features/explore/DisclosureTrend';
import { AppSectionLink } from '../features/explore/AppSectionLink';
import { CoverageView } from '../features/coverage/CoverageView';
import { AppHeader } from './AppHeader';
import { DailyOverview } from '../features/overview/DailyOverview';
import { publishedBriefRecords } from '../features/overview/brief';
import { MobilePaneSwitch } from '../features/explore/MobilePaneSwitch';
import { useMobileIncidentFocus } from '../features/incidents/useMobileIncidentFocus';
import { Briefings } from '../features/briefings/Briefings';
import { auState } from '../features/explore/auStates';
import { PeriodSelect } from '../features/explore/PeriodSelect';
import { IncidentLink } from '../features/explore/IncidentLink';
import nzRegions from '../features/map/nz-regions.json';
import { nzRegionIso } from '../features/explore/nzRegionCodes';
import { IncidentDetail } from '../features/incidents/IncidentDetail';
import type { ActivityView } from '../features/map/ThreatActivity';
import { Resources } from '../features/resources/Resources';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { loadPublishedDetails, type LoadedSnapshot } from '../data/loadSnapshot';
import type { PublishedDetails } from '../domain/published-snapshot';
import { incidentView, readView, writeView, type ViewState } from '../features/explore/view';
import { publishedSectorCounts, selectPublishedRecords, snapshotDay } from '../features/explore/published';
const Geography = lazy(() => import('../features/map/Geography').then(module => ({ default: module.Geography })));
const ThreatActivity = lazy(() => import('../features/map/ThreatActivity').then(module => ({ default: module.ThreatActivity })));
const countryCodes: Record<string, string> = { AUS: 'AU', NZL: 'NZ' };
const mapCodes: Record<string, string> = { AU: 'AUS', NZ: 'NZL' };
function dateLabel(range: { earliest: string | null; latest: string | null } | null): string {
  if (!range) return 'Not established';
  if (!range.earliest) return `By ${range.latest}`;
  if (!range.latest) return `From ${range.earliest}`;
  return range.earliest === range.latest ? range.earliest : `${range.earliest} to ${range.latest}`;
}
function readPublishedView(): ViewState {
  const { search, hash } = window.location;
  const view = readView(search, hash);
  return !search && !hash ? { ...view, country: 'ALL', days: 0 } : view;
}

export function PublishedApp({ snapshot }: { snapshot: LoadedSnapshot }) {
  const [view, setView] = useState<ViewState>(readPublishedView);
  const [details, setDetails] = useState<PublishedDetails | null>(null);
  const [detailError, setDetailError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [mapMode, setMapMode] = useState<'impact' | 'activity'>('impact');
  const [activityCountry, setActivityCountry] = useState('ALL');
  const [activityView, setActivityView] = useState<ActivityView>({ direction: 'target', period: 7 });
  const [distribution, setDistribution] = useState<{ country: string; share: number }[]>([]);
  const detailRef = useRef<HTMLElement>(null);
  const covered = useMemo(() => snapshot.manifest.coverage.countries.map(code => mapCodes[code]).filter((code): code is string => Boolean(code)), [snapshot]);
  function changeView(changes: Partial<ViewState>, replace = false) {
    const next = { ...view, ...changes };
    window.history[replace ? 'replaceState' : 'pushState'](null, '', `${window.location.pathname}${writeView(next)}${changes.appView && changes.appView !== view.appView ? '' : window.location.hash}`);
    setView(next);
  }
  useEffect(() => { const listener = () => setView(readPublishedView()); window.addEventListener('popstate', listener); window.addEventListener('hashchange', listener); return () => { window.removeEventListener('popstate', listener); window.removeEventListener('hashchange', listener); }; }, []);
  useEffect(() => {
    if (view.appView !== 'explore' || !view.selected || details) return;
    const controller = new AbortController();
    loadPublishedDetails(import.meta.env.BASE_URL, snapshot, controller.signal).then(setDetails).catch(() => { if (!controller.signal.aborted) setDetailError(true); });
    return () => controller.abort();
  }, [view.selected, view.appView, details, snapshot, retry]);
  const records = useMemo(() => selectPublishedRecords(snapshot.index.incidents, snapshot.manifest.generatedAt, view), [snapshot, view]);
  const sectorCounts = useMemo(() => publishedSectorCounts(records), [records]);
  const sectors = useMemo(() => [...new Set(snapshot.index.incidents.flatMap(item => item.organisations.filter(org => org.role === 'victim' || org.role === 'downstream').flatMap(org => org.sector ? [org.sector] : [])))].sort(), [snapshot]);
  const years = useMemo(() => [...new Set(snapshot.index.incidents.flatMap(item => item.disclosure?.earliest && item.disclosure.earliest === item.disclosure.latest ? [item.disclosure.earliest.slice(0, 4)] : []))].sort().reverse(), [snapshot]);
  const selected = records.find(item => item.id === view.selected);
  const detail = details?.incidents.find(item => item.id === selected?.id);
  const showMap = view.appView === 'explore' && view.pane === 'map' && !selected;
  const showActivity = showMap && mapMode === 'activity';
  useMobileIncidentFocus(view.selected, view.appView === 'explore' && Boolean(detail || detailError), detailRef);
  const missingExact = snapshot.index.incidents.filter(item => !item.disclosure?.earliest || item.disclosure.earliest !== item.disclosure.latest).length;
  const countrySupported = view.country === 'ALL' || Boolean(countryCodes[view.country] && snapshot.manifest.coverage.countries.includes(countryCodes[view.country]));
  const knownSelection = snapshot.index.incidents.some(item => item.id === view.selected);
  const supportedRegion = !view.region || Boolean(view.country === 'AUS' ? auState(view.region)?.iso : view.country === 'NZL' && nzRegionIso[view.region]);
  const selectionHidden = knownSelection && (!countrySupported || !supportedRegion || !selected);
  return <>
    <a className="skip-link" href="#incident-explorer" onClick={event => { if (view.pane === 'map' || view.appView !== 'explore') { event.preventDefault(); changeView({ appView: 'explore', pane: 'list' }); requestAnimationFrame(() => document.getElementById('incident-explorer')?.focus()); } }}>Skip to incident explorer</a>
    <AppHeader view={view} onChange={changeView} />
    <main className="published-app" data-app-view={view.appView}>
      {view.appView === 'overview' && <DailyOverview mode="published" asOf={snapshotDay(snapshot.manifest.generatedAt)}
        records={publishedBriefRecords(snapshot.index.incidents, mapCodes)} view={view} onChange={changeView} />}
      {!showMap && <div className="notice"><strong>Coverage:</strong> {snapshot.manifest.coverage.description} Counts represent this dataset, not all attacks.</div>}
      {(view.appView === 'explore' || view.appView === 'trends') && <><MobilePaneSwitch pane={view.selected ? 'list' : view.pane} onChange={pane => changeView({ pane, selected: null })} />
      {showMap && <div className="map-modes" role="group" aria-label="Map data">
        <button type="button" aria-pressed={!showActivity} onClick={() => setMapMode('impact')}>Incident impact</button>
        <button type="button" aria-pressed={showActivity} onClick={() => { if (!showActivity) { setDistribution([]); setMapMode('activity'); } }}>Threat activity</button>
      </div>}
      <div className="observatory-workspace" data-pane={showMap ? 'map' : 'list'}>{showMap && <div id="geography-panel" className="map-pane" tabIndex={-1}><Suspense fallback={<p role="status">Loading geographic view…</p>}><Geography published covered={covered} country={showActivity ? activityCountry : view.country} region={showActivity ? null : view.region} activity={showActivity ? distribution : undefined} onCountryChange={showActivity ? setActivityCountry : country => changeView({ country, region: null, selected: null })} onRegionChange={region => changeView({ region, selected: null })} /></Suspense></div>}
      {showActivity ? <Suspense fallback={<p role="status">Loading threat activity…</p>}><ThreatActivity country={activityCountry} view={activityView} onViewChange={setActivityView} onCountryChange={setActivityCountry} onDistributionChange={setDistribution} /></Suspense> :
      <section id="incident-explorer" tabIndex={-1} className="workspace" data-detail-open={view.appView === 'explore' && Boolean(selected)} aria-labelledby="published-heading"><div className="section-heading"><h1 className="workspace-title" id="published-heading">{view.appView === 'trends' ? 'Disclosure trends' : 'Public disclosures'}</h1></div>
        <div className="filters"><label>Geography<select value={view.country} onChange={event => changeView({ country: event.target.value, region: null, selected: null })}><option value="AUS">Australia</option><option value="NZL">New Zealand</option><option value="ALL">All snapshot records</option>{!['AUS', 'NZL', 'ALL'].includes(view.country) && <option value={view.country}>{view.country} · not listed</option>}</select></label><PeriodSelect view={view} years={years} asOf={snapshotDay(snapshot.manifest.generatedAt)} onChange={changeView} /><label>Sector<select value={view.sector} onChange={event => changeView({ sector: event.target.value, selected: null })}><option value="">All sectors</option><option value="__unknown__">Sector not established</option>{view.sector && view.sector !== '__unknown__' && !sectors.includes(view.sector as typeof sectors[number]) && <option value={view.sector}>Unavailable sector: {view.sector}</option>}{sectors.map(sector => <option key={sector} value={sector}>{sector}</option>)}</select></label><label>Find an organisation<input type="search" value={view.query} onChange={event => changeView({ query: event.target.value, selected: null }, true)} placeholder="Search names" /></label></div>
        <p className="filter-note">All date filters stop at the snapshot date in UTC; custom ranges include both endpoints. {missingExact} of {snapshot.index.incidents.length} records have an imprecise or unknown disclosure date and appear only under “All dates”. Country filters include only documented affected geography; records without it remain visible in “All snapshot records”.</p>
        {selectionHidden && <div className="selection-notice" role="status"><p>The selected incident is outside the current filters.</p><button className="clear-selection" onClick={() => changeView(incidentView(view.selected!))}>Show selected incident</button></div>}
        {!countrySupported ? <p className="empty" role="status">This country is not listed in the snapshot coverage. That does not mean no incidents occurred.</p> : !supportedRegion ? <p className="empty" role="status">This map category has no equivalent supported incident region. Country-level records cannot be assigned to it without evidence.</p> : <>{view.region && <div className="filter-note"><p>{view.country === 'AUS' ? 'Australia' : 'New Zealand'} / {view.country === 'AUS' ? auState(view.region)?.name : nzRegions.find(region => region.code === view.region)?.name ?? view.region}</p><p>Regional results include only incidents with this documented affected region. Country-only and unknown regional associations are excluded; no matching records does not mean no incidents occurred.</p><button className="clear-selection" onClick={() => changeView({ region: null, selected: null })}>{view.country === 'AUS' ? 'All Australia' : 'All New Zealand'}</button></div>}<div className="metrics"><div><span>MATCHING INCIDENTS</span><strong>{records.length}</strong><small>Selected snapshot records</small></div><div><span>ORGANISATIONS</span><strong>{new Set(records.flatMap(item => item.organisations.map(org => org.id))).size}</strong><small>Distinct linked organisations</small></div><div><span>DATE BASIS</span><strong className="metric-text">Disclosure</strong><small>Not necessarily the attack date</small></div></div>
        <div className="columns"><div className="feed-column"><div className="list-heading"><h3>Incident feed</h3><span>{records.length} {records.length === 1 ? 'RECORD' : 'RECORDS'}</span></div>{records.length ? <div className="feed">{records.map(item => <button key={item.id} data-incident-id={item.id} className={`record ${view.selected === item.id ? 'selected' : ''}`} onClick={() => { setDetailError(false); changeView({ selected: item.id, pane: 'list' }); }} aria-pressed={view.selected === item.id}><span className="record-top"><span>{dateLabel(item.disclosure)}</span></span><strong>{item.organisations.map(org => org.name).join(' · ') || 'Organisation not established'}</strong><small>{[...new Set(item.organisations.flatMap(org => org.sector ? [org.sector] : []))].join(' · ') || 'Sector not established'}</small></button>)}</div> : <div className="empty"><p>No matching records in this selection. Coverage is incomplete.</p>{snapshot.index.incidents.length > 0 && <button className="clear-selection" onClick={() => changeView({ country: 'ALL', region: null, days: 0, year: null, range: null, sector: '', query: '', selected: null })}>Clear filters</button>}</div>}</div>
        <aside ref={detailRef} tabIndex={-1} className="detail" aria-live="polite">{selected && <button type="button" className="mobile-back" onClick={() => changeView({ selected: null, pane: 'list' })}>← Back to results</button>}{!view.selected ? <><h3>Incident evidence</h3><p>Select a record to load its evidence and known details.</p></> : !selected ? <><h3>Incident unavailable</h3><p>This incident is not in the current selection or snapshot.</p><button className="clear-selection" onClick={() => changeView({ selected: null })}>Clear selection</button></> : detailError ? <><h3>Details unavailable</h3><p>The evidence asset could not be verified. Try again.</p><button className="clear-selection" onClick={() => { setDetailError(false); setRetry(value => value + 1); }}>Retry details</button></> : !detail ? <p role="status">Loading evidence…</p> : <><IncidentDetail incident={detail} summary={selected} details={details!} guidance={<><AppSectionLink view={view} onChange={changeView} section="threat-briefings">Understand common threats ↓</AppSectionLink><AppSectionLink view={view} onChange={changeView} section="protect-yourself">Guidance if you are affected ↓</AppSectionLink></>} /><IncidentLink id={selected.id} published /></>}</aside></div>
        <DisclosureTrend records={records} />
        <section className="trend-panel" aria-labelledby="published-sector"><div className="list-heading"><h3 id="published-sector">Affected sectors</h3><span>SELECTED SNAPSHOT RECORDS</span></div><p>Based on documented victim and downstream organisations. An incident can appear in more than one sector; unknown includes incidents with an unclassified affected organisation or no affected organisation recorded.</p>{sectorCounts.length ? <ul className="sector-list">{sectorCounts.map(({ sector, count }) => <li key={sector}><span>{sector === '__unknown__' ? 'Sector not established' : sector}</span><strong>{count}</strong></li>)}</ul> : <p>No records in this selection.</p>}</section>
</>}
      </section>}</div>{showMap && <div className="notice"><strong>Coverage:</strong> {snapshot.manifest.coverage.description} See the map legend for the selected dataset.</div>}</>}{view.appView === 'coverage' && <CoverageView coverage={{ mode: 'published', generatedAt: snapshot.manifest.generatedAt, recordCount: snapshot.index.incidents.length, countries: snapshot.manifest.coverage.countries, description: snapshot.manifest.coverage.description, version: snapshot.manifest.datasetVersion }} />}{view.appView === 'briefings' && <Briefings helpLink={<AppSectionLink view={view} onChange={changeView} section="protect-yourself">find local help</AppSectionLink>} />}{view.appView === 'help' && <Resources />}<footer><span>CYBER / OBSERVATORY</span><span>Evidence-linked static snapshot · {snapshotDay(snapshot.manifest.generatedAt)}</span></footer></main>
  </>;
}
