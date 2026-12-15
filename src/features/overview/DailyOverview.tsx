import { useState } from 'react';
import { AnzOutline } from '../map/AnzOutline';
import { incidentView, writeView, type ViewState } from '../explore/view';
import { briefDay, buildBrief, type BriefRecord } from './brief';
import { OfficialSourceLeads } from './OfficialSourceLeads';
import styles from './DailyOverview.module.css';

const dateFormatter = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const formatDay = (day: string) => dateFormatter.format(new Date(`${day}T00:00:00Z`));
const countries = [{ code: 'AUS', name: 'Australia' }, { code: 'NZL', name: 'New Zealand' }];
const developmentLabels = { impact: 'Impact update', response: 'Response update', recovery: 'Recovery update', correction: 'Correction' };

function RecordDate({ record }: { record: BriefRecord }) {
  const day = record.disclosure?.earliest === record.disclosure?.latest ? record.disclosure?.earliest : null;
  if (day) return <time dateTime={day}>{formatDay(day)}</time>;
  const { earliest, latest } = record.disclosure ?? {};
  if (earliest && latest) return <span>{formatDay(earliest)} – {formatDay(latest)}</span>;
  if (latest) return <span>By {formatDay(latest)}</span>;
  return <span>{earliest ? `From ${formatDay(earliest)}` : 'Disclosure date unknown'}</span>;
}

export function DailyOverview({ mode, asOf, records, view, onChange }: {
  mode: 'pilot' | 'published';
  asOf: string | null;
  records: BriefRecord[];
  view: ViewState;
  onChange: (next: Partial<ViewState>) => void;
}) {
  const [period, setPeriod] = useState<7 | 30>(7);
  const now = new Date();
  const day = mode === 'pilot' && asOf ? asOf : briefDay(now);
  const { recent, ordered, evidence, developments, recentDevelopments, trend, dated, sectors, countsAvailable, completeDevelopmentIndex, range } = buildBrief(records, day, asOf, period);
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
        <span>{mode === 'pilot' ? 'Pilot snapshot' : 'Snapshot built'}</span>
        <strong>{asOf ? formatDay(asOf) : 'Loading snapshot'}</strong>
        {staleSnapshot && <small className={styles.pilot}>Over 3 days old</small>}
      </a>
    </div>
    <div className={styles.briefBar}>
      <div><strong>{countsAvailable ? recent.length : '—'}</strong><span>Exact-date disclosures</span></div>
      {mode === 'published' && <div><strong>{countsAvailable ? developmentCount : '—'}</strong><span>{completeDevelopmentIndex ? 'Reviewed developments' : 'Incidents with a reviewed update'}</span></div>}
      <fieldset className={styles.period}><legend>Briefing period</legend>{([7, 30] as const).map(days =>
        <button type="button" key={days} aria-pressed={period === days} onClick={() => setPeriod(days)}>{days} days</button>)}</fieldset>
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
      <section className={`${styles.panel} ${styles.disclosurePanel}`} aria-labelledby="disclosure-head">
        <div className={styles.panelHead}><div><h2 id="disclosure-head">New disclosures</h2><p>{countsAvailable ? `${recent.length} with an exact date in the last ${period} days` : 'This period is newer than the available release'}</p></div><a {...link(archive)}>All incidents <span aria-hidden="true">↗</span></a></div>
        {!recent.length && <p className={styles.empty}>{countsAvailable ? 'No exactly dated disclosures in this release for the selected period.' : 'Check official notices for more recent source activity.'}</p>}
        {!recent.length && ordered.length > 0 && <h3 className={styles.archiveLabel}>From the archive</h3>}
        {(recent.length > 0 || ordered.length > 0) && <ul className={styles.records}>
          {(recent.length ? recent : ordered).slice(0, 5).map(item => <li key={item.id}><a {...link(incidentView(item.id))}>
            <div><strong>{item.name}</strong><small>{[...item.countries.map(code => countries.find(country => country.code === code)?.name ?? code), ...item.sectors].join(' · ') || 'Geography and sector unknown'}</small></div>
            <span className={styles.when}><RecordDate record={item} /><span aria-hidden="true">↗</span></span>
          </a></li>)}
        </ul>}
      </section>
      <section className={`${styles.panel} ${styles.developmentPanel}`} aria-labelledby="developments-head">
        <div className={styles.panelHead}><div><h2 id="developments-head">Material developments</h2><p>Reviewed changes to impact, response or recovery</p></div></div>
        {!recentDevelopments.length && <p className={styles.empty}>{mode === 'pilot' ? 'Reviewed developments are unavailable in the pilot.' : 'No reviewed developments in this release for the selected period.'}</p>}
        {!recentDevelopments.length && developments.length > 0 && <h3 className={styles.archiveLabel}>Earlier developments</h3>}
        {developments.length > 0 && <ul className={styles.records}>{(recentDevelopments.length ? recentDevelopments : developments).slice(0, 5).map(({ item, development, key }) => <li key={key}><a {...link(incidentView(item.id))}>
          <div><small className={styles.followUp}>{developmentLabels[development.kind]} · {development.evidence.publisher}</small><strong>{item.name}</strong><small className={styles.report}>{development.statement}</small></div>
          <span className={styles.when}><time dateTime={development.evidence.day}>{formatDay(development.evidence.day)}</time><span aria-hidden="true">↗</span></span>
        </a></li>)}</ul>}
      </section>
      <section className={`${styles.panel} ${styles.evidencePanel}`} aria-labelledby="evidence-head">
        <div className={styles.panelHead}><div><h2 id="evidence-head">Latest evidence</h2><p>Dated source documents, newest first</p></div></div>
        {evidence.length ? <ul className={styles.records}>{evidence.slice(0, 4).map(({ item, evidence: source }) => <li key={item.id}><a {...link(incidentView(item.id))}>
          <div><strong>{source.title ?? source.publisher}</strong><small>{item.name} · {source.title ? source.publisher : 'Source document'}</small>{item.disclosure?.latest && source.day > item.disclosure.latest && <small className={styles.followUp}>Evidence published after disclosure</small>}</div>
          <span className={styles.when}><time dateTime={source.day}>{formatDay(source.day)}</time><span aria-hidden="true">↗</span></span>
        </a></li>)}</ul> : <p className={styles.empty}>{mode === 'pilot' ? 'Pilot records do not include reviewed source dates.' : 'Dated evidence is unavailable in this snapshot.'}</p>}
      </section>
      </div><div className={styles.context}>
      {mode === 'published' && <OfficialSourceLeads now={now.getTime()} />}
      {mode === 'published' && sectors.length > 0 && <section className={styles.panel} aria-labelledby="brief-sectors">
        <div className={styles.panelHead}><div><h2 id="brief-sectors">Affected sectors</h2><p>{recent.length} dated disclosures · sectors can overlap</p></div></div>
        <ul className={styles.records}>{sectors.slice(0, 5).map(([sector, count]) => <li key={sector}>
          <a {...link({ ...archive, range, sector })}><strong>{sector === '__unknown__' ? 'Sector not established' : sector}</strong><span>{count}</span></a>
        </li>)}</ul>
      </section>}
      <section className={styles.panel} aria-labelledby="region-head">
        <div className={styles.panelHead}><div><h2 id="region-head">Regional coverage</h2><p>{mode === 'pilot' ? 'Pilot country tags' : 'Documented affected geography'}</p></div><a {...link({ ...archive, pane: 'map' })}>Open map <span aria-hidden="true">↗</span></a></div>
        <a className={styles.map} aria-label="Open the interactive ANZ map" {...link({ ...archive, pane: 'map' })}><AnzOutline /></a>
        <div className={styles.countries}>{countries.map(({ code, name }) => <a key={code} {...link({ ...archive, country: code })}>
          <span>{name}</span><strong>{records.filter(item => item.countries.includes(code)).length} <small>in snapshot</small></strong>
        </a>)}</div>
      </section>
      <section className={`${styles.panel} ${styles.trendPanel}`} aria-labelledby="trend-head">
        <div className={styles.panelHead}><div><h2 id="trend-head">Disclosure trend</h2><p>Six calendar months · exact dates only</p></div><a {...link({ ...archive, appView: 'trends' })}>View trends <span aria-hidden="true">↗</span></a></div>
        {hasTrend && <ul className={styles.trend}>{trend.map(item => <li key={item.month}><span>{item.count || '—'}</span><div aria-hidden="true"><i style={{ height: `${item.count / trendMax * 100}%` }} /></div><time dateTime={item.month}>{item.label}</time></li>)}</ul>}
        <p className={styles.chartNote}>{hasTrend ? 'Dash means no exactly dated record in the snapshot.' : 'No exactly dated disclosures in this six-month window.'} {dated} of {records.length} records have an exact disclosure date.</p>
      </section>
      </div></div>
  </section>;
}
