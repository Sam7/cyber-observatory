import { AppSectionLink } from '../features/explore/AppSectionLink';
import { CoverageView } from '../features/coverage/CoverageView';
import { AppHeader } from './AppHeader';
import { DailyOverview } from '../features/overview/DailyOverview';
import { MobilePaneSwitch } from '../features/explore/MobilePaneSwitch';
import { useMobileIncidentFocus } from '../features/incidents/useMobileIncidentFocus';
import { Briefings } from '../features/briefings/Briefings';
import { PeriodSelect } from '../features/explore/PeriodSelect';
import { IncidentLink } from '../features/explore/IncidentLink';
import { Resources } from '../features/resources/Resources';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { PilotDatasetSchema, type PilotDataset } from '../domain/pilot';
import { loadPublishedSnapshot, type LoadedSnapshot } from '../data/loadSnapshot';
import { PublishedApp } from './PublishedApp';
import { incidentView, monthlyCounts, readView, selectRecords, writeView, type ViewState } from '../features/explore/view';
const Geography = lazy(() => import('../features/map/Geography').then(module => ({ default: module.Geography })));
const ResearchApp = import.meta.env.DEV && import.meta.env.MODE === 'research' &&
  ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname)
  ? lazy(() => import('./ResearchApp').then(module => ({ default: module.ResearchApp }))) : null;

const statusLabels = { confirmed: 'Pilot: confirmed', claimed: 'Unverified claim', reported: 'Secondary report', disputed: 'Disputed', retracted: 'Retracted' } as const;

function evidenceUrl(url: string): string | null {
  try { const parsed = new URL(url); return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : null; } catch { return null; }
}
function displayDate(date: string) {
  return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

export function App() {
  if (ResearchApp) return <Suspense fallback={<main><p role="status">Loading the research draft…</p></main>}><ResearchApp /></Suspense>;
  return <PublicApp />;
}

function PublicApp() {
  const [mode, setMode] = useState<{ type: 'loading' } | { type: 'pilot' } | { type: 'published'; snapshot: LoadedSnapshot } | { type: 'error' }>({ type: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    loadPublishedSnapshot(import.meta.env.BASE_URL, controller.signal).then(snapshot => setMode(snapshot ? { type: 'published', snapshot } : { type: 'pilot' })).catch(() => { if (!controller.signal.aborted) setMode({ type: 'error' }); });
    return () => controller.abort();
  }, []);
  if (mode.type === 'loading') return <main><p className="empty" role="status">Loading the observatory…</p></main>;
  if (mode.type === 'error') return <main><p className="empty" role="alert">The dataset manifest or index could not be verified. Please try again later.</p></main>;
  return mode.type === 'published' ? <PublishedApp snapshot={mode.snapshot} /> : <PilotApp />;
}

function PilotApp() {
  const [data, setData] = useState<PilotDataset | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<ViewState>(() => readView(window.location.search, window.location.hash));
  const detailRef = useRef<HTMLElement>(null);
  function changeView(changes: Partial<ViewState>, replace = false) {
    const next = { ...view, ...changes };
    const url = `${window.location.pathname}${writeView(next)}${changes.appView && changes.appView !== view.appView ? '' : window.location.hash}`;
    window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
    setView(next);
  }
  useEffect(() => {
    const onPopState = () => setView(readView(window.location.search, window.location.hash));
    window.addEventListener('popstate', onPopState); window.addEventListener('hashchange', onPopState);
    return () => { window.removeEventListener('popstate', onPopState); window.removeEventListener('hashchange', onPopState); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${import.meta.env.BASE_URL}data/pilot.json`, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Unable to load the pilot dataset');
      return response.json() as Promise<unknown>;
    }).then(value => setData(PilotDatasetSchema.parse(value))).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const records = useMemo(() => data ? selectRecords(data.incidents, data.as_of, view) : [], [data, view]);
  const months = useMemo(() => monthlyCounts(records), [records]);
  const years = useMemo(() => [...new Set((data?.incidents ?? []).filter(item => item.disclosed <= data!.as_of).map(item => item.disclosed.slice(0, 4)))].sort().reverse(), [data]);
  const sectors = useMemo(() => [...new Set(data?.incidents.map(item => item.sector) ?? [])].sort(), [data]);
  const detail = records.find(item => item.id === view.selected);
  const selectedRecord = data?.incidents.find(item => item.id === view.selected);
  const selectionHidden = selectedRecord && (!['AUS', 'NZL', 'ALL'].includes(view.country) || view.region || !detail);
  useMobileIncidentFocus(view.selected, view.appView === 'explore' && Boolean(detail), detailRef);
  return <>
    <a className="skip-link" href="#incident-explorer" onClick={event => { if (view.pane === 'map' || view.appView !== 'explore') { event.preventDefault(); changeView({ appView: 'explore', pane: 'list' }); requestAnimationFrame(() => document.getElementById('incident-explorer')?.focus()); } }}>Skip to incident explorer</a>
    <AppHeader view={view} onChange={changeView} />
    <main data-app-view={view.appView}>
      {view.appView === 'overview' && <><DailyOverview mode="pilot" asOf={data?.as_of ?? null} records={(data?.incidents ?? []).filter(item => item.status === 'confirmed' && item.disclosed <= data!.as_of).map(item => ({ id: item.id, name: item.organisation, disclosure: { earliest: item.disclosed, latest: item.disclosed }, countries: item.countries, sectors: [item.sector] }))} view={view} onChange={changeView} />{failed && <p role="alert">The pilot dataset could not be loaded. Please try again later.</p>}</>}
      <section className="intro"><div><p className="eyebrow">PUBLIC INCIDENT RESEARCH <span>/</span> ANZ PILOT</p><h1>A clearer view of<br /><em>cyber incidents.</em></h1><p className="lead">Explore public disclosures, trace the evidence, and understand what is known.</p><a className="intro-link" href="#incident-explorer">Explore the incidents <span aria-hidden="true">↘</span></a></div><div className="snapshot"><span>DATA SNAPSHOT</span><strong>{data ? displayDate(data.as_of) : '—'}</strong><small>Manually curated · not live</small></div></section>
      <div className="notice"><strong>Research prototype.</strong> This small, incomplete sample has not been independently audited for publication. Records, source links and possible duplicates require review. Counts are not a measure of all cyber attacks.</div>
      {(view.appView === 'explore' || view.appView === 'trends') && <><MobilePaneSwitch pane={view.selected ? 'list' : view.pane} onChange={pane => changeView({ pane, selected: null })} /><div className="observatory-workspace" data-pane={view.selected ? 'list' : view.pane}><div id="geography-panel" className="map-pane" tabIndex={-1}><Suspense fallback={<p role="status">Loading geographic view…</p>}><Geography country={view.country} region={view.region} onCountryChange={country => changeView({ country, region: null, selected: null })} onRegionChange={region => changeView({ region, selected: null })} /></Suspense></div>
      <section id="incident-explorer" tabIndex={-1} className="workspace" data-detail-open={view.appView === 'explore' && Boolean(detail)} aria-labelledby="explore-title"><div className="section-heading"><div><p className="eyebrow">{view.appView === 'trends' ? '02 / TRENDS' : '01 / EXPLORE'}</p><h2 id="explore-title">{view.appView === 'trends' ? 'Disclosure trends' : 'Public disclosures'}</h2></div><span className="tag">PILOT DATA</span></div>
        <div className="filters"><label>Geography<select value={view.country} onChange={e => changeView({ country: e.target.value as ViewState['country'], region: null, selected: null })}><option value="AUS">Australia</option><option value="NZL">New Zealand</option><option value="ALL">All pilot records</option>{!["AUS", "NZL", "ALL"].includes(view.country) && <option value={view.country}>{view.country} · not monitored</option>}</select></label><PeriodSelect pilot view={view} years={years} asOf={data?.as_of} onChange={changeView} /><label>Sector<select value={view.sector} onChange={e => changeView({ sector: e.target.value, selected: null })}><option value="">All sectors</option>{view.sector && !sectors.includes(view.sector) && <option value={view.sector}>Unavailable sector: {view.sector}</option>}{sectors.map(sector => <option key={sector} value={sector}>{sector}</option>)}</select></label><label>Find an organisation<input type="search" value={view.query} onChange={e => changeView({ query: e.target.value, selected: null }, true)} placeholder="Search names" /></label><label className="check"><input type="checkbox" checked={view.claims} onChange={e => changeView({ claims: e.target.checked, selected: null })} /> Include non-confirmed records</label></div>
        <p className="filter-note">All date filters stop at the snapshot date; custom ranges include both endpoints. Dates use UTC and do not indicate live activity.</p>
        {selectionHidden && <div className="selection-notice" role="status"><p>The selected pilot record is outside the current filters.</p><button className="clear-selection" onClick={() => changeView(incidentView(selectedRecord.id, selectedRecord.status !== 'confirmed'))}>Show selected incident</button></div>}
        {failed ? <p role="alert" className="empty">The pilot dataset could not be loaded. Please try again later.</p> : !data ? <p className="empty" role="status">Loading the pilot dataset…</p> : !["AUS", "NZL", "ALL"].includes(view.country) ? <p className="empty" role="status">{view.country} is not monitored in this pilot. The absence of records does not mean no incidents occurred.</p> : view.region ? <p className="empty" role="status">Regional impact is not established in this pilot. Country-level records cannot be assigned to a specific region without evidence.</p> : <><div className="metrics"><div><span>MATCHING RECORDS</span><strong>{records.length}</strong><small>Incomplete pilot selection</small></div><div><span>ORGANISATIONS</span><strong>{new Set(records.map(item => item.organisation)).size}</strong><small>Distinct names in selection</small></div><div><span>DATE BASIS</span><strong className="metric-text">Disclosure</strong><small>Not the date of the attack</small></div></div>
        <div className="columns"><div className="feed-column"><div className="list-heading"><h3>Incident feed</h3><span>{records.length} RECORDS</span></div>{records.length === 0 ? <p className="empty">No matching pilot records. This does not mean no incidents occurred.</p> : <div className="feed">{records.map(item => <button key={item.id} data-incident-id={item.id} className={`record ${view.selected === item.id ? 'selected' : ''}`} onClick={() => changeView({ selected: item.id })} aria-pressed={view.selected === item.id}><span className="record-top"><time dateTime={item.disclosed}>{displayDate(item.disclosed)}</time><span className={item.status === 'confirmed' ? 'confirmed' : 'claim'}>{statusLabels[item.status]}</span></span><strong>{item.organisation}</strong><small>{item.sector} · {item.kind}</small></button>)}</div>}</div><aside ref={detailRef} tabIndex={-1} className="detail" aria-live="polite">{detail && <button type="button" className="mobile-back" onClick={() => changeView({ selected: null, pane: 'list' })}>← Back to results</button>}{detail ? <><p className="eyebrow">EVIDENCE / PILOT RECORD</p><h3>{detail.organisation}</h3><p>{detail.summary}</p><dl><dt>Disclosure</dt><dd>{displayDate(detail.disclosed)}</dd><dt>Classification</dt><dd>{detail.kind}</dd><dt>Record status</dt><dd>{statusLabels[detail.status]} · review required</dd></dl><><AppSectionLink view={view} onChange={changeView} section="threat-briefings">Understand common threats ↓</AppSectionLink><AppSectionLink view={view} onChange={changeView} section="protect-yourself">Guidance if you are affected ↓</AppSectionLink></><IncidentLink id={detail.id} includeNonConfirmed={detail.status !== 'confirmed'} /><h4>Original sources</h4>{detail.evidence.map(e => { const url = evidenceUrl(e.url); return url ? <a key={url} href={url} target="_blank" rel="noopener noreferrer">{e.label} ↗</a> : null; })}</> : view.selected ? <><p className="eyebrow">02 / EVIDENCE</p><h3>Incident unavailable</h3><p>This incident is not in the current selection or snapshot. Adjust the filters or clear the selection.</p><button className="clear-selection" onClick={() => changeView({ selected: null })}>Clear selection</button></> : <><p className="eyebrow">02 / EVIDENCE</p><h3>Follow the evidence.</h3><p>Select a record to read its pilot summary and original sources.</p><p>Geographic associations and attacker attribution must not be assumed from an organisation’s location.</p></>}</aside></div>        <section className="trend-panel" aria-labelledby="trend-title"><div className="list-heading"><h3 id="trend-title">Disclosures by month</h3><span>SELECTED PILOT RECORDS</span></div><p>Only months with matching records are shown. Incomplete coverage prevents reliable comparisons or growth rates.</p>{months.length ? <ul className="trend-list">{months.map(({ month, count }) => <li key={month}><span>{month}</span><span className="trend-track" aria-hidden="true"><span style={{ width: `${count / Math.max(...months.map(item => item.count)) * 100}%` }} /></span><strong>{count}</strong></li>)}</ul> : <p>No matching records for this selection.</p>}</section>
</>}
      </section></div></>}{view.appView === 'coverage' && <CoverageView coverage={{ mode: 'pilot', asOf: data?.as_of ?? null, recordCount: data?.incidents.length ?? null, countries: Object.entries(data?.coverage ?? {}), failed }} />}{view.appView === 'briefings' && <Briefings helpLink={<AppSectionLink view={view} onChange={changeView} section="protect-yourself">find local help</AppSectionLink>} />}{view.appView === 'help' && <Resources />}<footer><span>CYBER / OBSERVATORY</span><a href="./prototype/">Historical globe prototype ↗</a></footer>
    </main>
  </>;
}
