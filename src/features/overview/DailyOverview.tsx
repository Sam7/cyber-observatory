import { useState } from 'react';
import { developmentLabels } from '../../domain/publication';
import { AnzOutline } from '../map/AnzOutline';
import { incidentView, writeView, type ViewState } from '../explore/view';
import { briefDay, buildBrief, type BriefRecord } from './brief';
import { OfficialSourceLeads } from './OfficialSourceLeads';

import styles from './DailyOverview.module.css';

const dateFormatter = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const formatDay = (day: string) => dateFormatter.format(new Date(`${day}T00:00:00Z`));
const countries = [{ code: 'AUS', name: 'Australia' }, { code: 'NZL', name: 'New Zealand' }];

function RecordDate({ record }: { record: BriefRecord }) {
  const day = record.disclosure?.earliest === record.disclosure?.latest ? record.disclosure?.earliest : null;
  if (day) return <time dateTime={day}>{formatDay(day)}</time>;
  const { earliest, latest } = record.disclosure ?? {};
  if (earliest && latest) return <span>{formatDay(earliest)} – {formatDay(latest)}</span>;
  if (latest) return <span>By {formatDay(latest)}</span>;
  return <span>{earliest ? `From ${formatDay(earliest)}` : 'Disclosure date unknown'}</span>;
}

export function DailyOverview({ mode, asOf, records, view, onChange }: {
  mode: 'pilot' | 'published' | 'research';
  asOf: string | null;
  records: BriefRecord[];
  view: ViewState;
  onChange: (next: Partial<ViewState>) => void;
}) {
  const [period, setPeriod] = useState<0 | 7 | 30>(0);
  const [visible, setVisible] = useState(20);
  const now = new Date();
  const day = mode === 'pilot' && asOf ? asOf : briefDay(now);
  const { recent, trackRecord, recentDevelopments, trend, dated, sectors, countsAvailable, completeDevelopmentIndex, range } = buildBrief(records, day, asOf, period);
  const developmentCount = completeDevelopmentIndex ? recentDevelopments.length : new Set(recentDevelopments.map(row => row.item.id)).size;
  const staleSnapshot = mode === 'published' && asOf && Date.parse(day) - Date.parse(asOf) > 3 * 86_400_000;
  const trendMax = Math.max(1, ...trend.map(item => item.count));
  const archive = { appView: 'explore', country: 'ALL', region: null, pane: 'list', days: 0, range: null, year: null, selected: null, sector: '', query: '', claims: false } as const;
  const hasTrend = trend.some(item => item.count > 0);

  function link(next: Partial<ViewState>) {
    return {
      href: `${window.location.pathname}${writeView({ ...view, ...next })}`,
      onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onChange(next);
        const id = next.appView === 'coverage' ? 'coverage-view' : next.pane === 'map' ? 'geography-panel' : 'incident-explorer';
        requestAnimationFrame(() => document.getElementById(id)?.focus());
      },
    };
  }

  return <section id="daily-brief" tabIndex={-1} className={styles.overview} aria-labelledby="daily-heading">
    <div className={styles.heading}>
      <div><p className={styles.kicker}>Australia &amp; New Zealand</p><h1 id="daily-heading">Daily cyber brief</h1>{mode === 'pilot' && <p className={styles.pilot}>Records are awaiting editorial review.</p>}</div>
      <a className={styles.snapshot} {...link({ appView: 'coverage' })}>
        <span>{mode === 'research' ? 'Draft loaded' : mode === 'pilot' ? 'Pilot snapshot' : 'Snapshot built'}</span>
        <strong>{asOf ? formatDay(asOf) : 'Loading snapshot'}</strong>
        {staleSnapshot && <small className={styles.pilot}>Over 3 days old</small>}
      </a>
    </div>
    <div className={styles.briefBar}>
      <div><strong>{period ? countsAvailable ? recent.length : '—' : trackRecord.length}</strong><span>{period ? 'Exact-date disclosures' : mode === 'research' ? 'Draft records' : 'Incidents in the archive'}</span></div>
      {mode === 'published' && <div><strong>{countsAvailable ? developmentCount : '—'}</strong><span>{completeDevelopmentIndex ? 'Reviewed developments' : 'Incidents with a reviewed update'}</span></div>}
      <fieldset className={styles.period}><legend>Briefing period</legend>{([0, 7, 30] as const).map(days =>
        <button type="button" key={days} aria-pressed={period === days} onClick={() => { setPeriod(days); setVisible(20); }}>{days ? days + " days" : "All dates"}</button>)}</fieldset>
    </div>
    <form className={styles.search} role="search" aria-label="Incident archive" action={window.location.pathname} onSubmit={event => {
      event.preventDefault();
      const query = String(new FormData(event.currentTarget).get('q') ?? '').trim();
      onChange({ ...archive, query });
      requestAnimationFrame(() => document.getElementById('incident-explorer')?.focus());
    }}>
      <input type="hidden" name="country" value="ALL" />
      <input type="hidden" name="days" value="0" />
      <div><label htmlFor="archive-search">Search the incident archive</label><small>{records.length} {records.length === 1 ? 'record' : 'records'} in this snapshot</small></div>
      <input id="archive-search" name="q" type="search" placeholder="Organisation name" />
      <button type="submit">Find incidents</button>
    </form>
    <div className={styles.grid}><div className={styles.intelligence}>
      <section className={styles.panel} aria-labelledby="track-record-heading">
        <div className={styles.panelHead}><div><h2 id="track-record-heading">Incident track record</h2><p>One entry per incident, ordered by {mode === 'research' ? 'the latest activity recorded in the draft' : 'the latest reviewed activity'}.</p></div></div>
        {trackRecord.length === 0 && <p className={styles.empty}>{countsAvailable ? 'No dated incident activity in this period.' : 'The incident snapshot predates this period.'} {period > 0 && <button className={styles.emptyAction} type="button" onClick={() => setPeriod(0)}>Show all incidents</button>}</p>}
        {trackRecord.length > 0 && <ol className={styles.trackRecord}>{trackRecord.slice(0, visible).map(({ item, updates }) => <li key={item.id} className={styles.trackEntry}>
          <div className={styles.trackHead}>
            <div><h3><a {...link(incidentView(item.id))}>{item.name}</a></h3><small>{[...item.countries.map(code => countries.find(country => country.code === code)?.name ?? code), ...item.sectors].join(' · ') || 'Geography and sector unknown'}</small></div>
            <div className={styles.trackDate}><span>Disclosure</span><RecordDate record={item} /></div>
          </div>
          {updates.length > 0 && <ul className={styles.trackUpdates}>{updates.map(update => <li key={update.id}>
            <div><time dateTime={update.evidence.day}>{formatDay(update.evidence.day)}</time> · {developmentLabels[update.kind]} · {update.evidence.publisher}</div>
            <p>{update.statement}</p>
          </li>)}</ul>}
        </li>)}</ol>}
        {visible < trackRecord.length && <button className={styles.more} type="button" onClick={() => setVisible(value => value + 20)}>Show more incidents</button>}
      </section>
      </div><div className={styles.context}>
      {mode === 'published' && <OfficialSourceLeads now={now.getTime()} coverageLink={<a className={styles.sourceLink} {...link({ appView: 'coverage' })}>Official notices and source coverage <span aria-hidden="true">↗</span></a>} />}
      {mode === 'published' && sectors.length > 0 && <section className={styles.panel} aria-labelledby="brief-sectors">
        <div className={styles.panelHead}><div><h2 id="brief-sectors">Affected sectors</h2><p>{recent.length} dated disclosures · sectors can overlap</p></div></div>
        <ul className={styles.records}>{sectors.slice(0, 5).map(([sector, count]) => <li key={sector}>
          <a {...link({ ...archive, range: period ? range : null, sector })}><strong>{sector === '__unknown__' ? 'Sector not established' : sector}</strong><span>{count}</span></a>
        </li>)}</ul>
      </section>}
      <section className={styles.panel} aria-labelledby="region-head">
        <div className={styles.panelHead}><div><h2 id="region-head">Regional coverage</h2><p>{mode === 'pilot' ? 'Pilot country tags' : 'Documented affected geography'}</p></div><a {...link({ ...archive, pane: 'map' })}>Open map <span aria-hidden="true">↗</span></a></div>
        <a className={styles.map} aria-label="Open the interactive ANZ map" {...link({ ...archive, pane: 'map' })}><AnzOutline /></a>
        <div className={styles.countries}>{countries.map(({ code, name }) => <a key={code} {...link({ ...archive, country: code })}>
          <span>{name}</span><strong>{records.filter(item => item.countries.includes(code)).length} <small>in snapshot</small></strong>
        </a>)}</div>
      </section>
      {hasTrend && <section className={`${styles.panel} ${styles.trendPanel}`} aria-labelledby="trend-head">
        <div className={styles.panelHead}><div><h2 id="trend-head">Disclosure trend</h2><p>Six calendar months · exact dates only</p></div><a {...link({ ...archive, appView: 'trends' })}>View trends <span aria-hidden="true">↗</span></a></div>
        <ul className={styles.trend}>{trend.map(item => <li key={item.month}><span>{item.count || '—'}</span><div aria-hidden="true"><i style={{ height: `${item.count / trendMax * 100}%` }} /></div><time dateTime={item.month}>{item.label}</time></li>)}</ul>
        <p className={styles.chartNote}>Dash means no exactly dated record in the snapshot. {dated} of {records.length} records have an exact disclosure date.</p>
      </section>}
      </div></div>
  </section>;
}
