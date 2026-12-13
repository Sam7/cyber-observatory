import { OfficialSourceLeads } from './OfficialSourceLeads';
import { AnzOutline } from '../map/AnzOutline';
import { incidentView, writeView, type ViewState } from '../explore/view';
import type { PublishedIndex } from '../../domain/published-snapshot';
import styles from './DailyOverview.module.css';

type Record = {
  id: string;
  name: string;
  countries: string[];
  sectors: string[];
  disclosure: { earliest: string | null; latest: string | null } | null;
  latestEvidence?: { day: string; title?: string; publisher: string };
  latestDevelopment?: PublishedIndex['incidents'][number]['latestDevelopment'];
};

const dateFormatter = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const formatDay = (day: string) => dateFormatter.format(new Date(`${day}T00:00:00Z`));
const exactDay = (record: Record) => record.disclosure?.earliest === record.disclosure?.latest ? record.disclosure?.earliest : null;
const countries = [{ code: 'AUS', name: 'Australia' }, { code: 'NZL', name: 'New Zealand' }];
const dayMs = 86_400_000;

function RecordDate({ record }: { record: Record }) {
  const day = exactDay(record);
  if (day) return <time dateTime={day}>{formatDay(day)}</time>;
  const { earliest, latest } = record.disclosure ?? {};
  if (earliest && latest) return <span>{formatDay(earliest)} – {formatDay(latest)}</span>;
  if (latest) return <span>By {formatDay(latest)}</span>;
  return <span>{earliest ? `From ${formatDay(earliest)}` : 'Disclosure date unknown'}</span>;
}

export function DailyOverview({ mode, asOf, records, view, onChange }: {
  mode: 'pilot' | 'published';
  asOf: string | null;
  records: Record[];
  view: ViewState;
  onChange: (next: Partial<ViewState>) => void;
}) {
  const today = new Date();
  const clock = mode === 'pilot' && asOf ? Date.parse(asOf) : today.getTime();
  const day = new Date(clock).toISOString().slice(0, 10);
  const from = new Date(Date.parse(day) - 29 * dayMs).toISOString().slice(0, 10);
  const exact = records.filter(item => exactDay(item));
  const recent = exact.filter(item => exactDay(item)! >= from && exactDay(item)! <= day);
  const latestReports = records.filter(item => item.disclosure?.latest && item.disclosure.latest >= from && item.disclosure.latest <= day);
  const ordered = [...(latestReports.length ? latestReports : records)].sort((a, b) => (b.disclosure?.latest ?? '').localeCompare(a.disclosure?.latest ?? '') || a.name.localeCompare(b.name));
  const staleSnapshot = mode === 'published' && asOf && Date.parse(day) - Date.parse(asOf) > 3 * dayMs;
  const evidence = records.flatMap(item => item.latestEvidence && item.latestEvidence.day <= day ? [{ item, evidence: item.latestEvidence }] : [])
    .sort((a, b) => b.evidence.day.localeCompare(a.evidence.day) || a.item.id.localeCompare(b.item.id));
  const developments = records.flatMap(item => item.latestDevelopment && item.latestDevelopment.evidence.day <= day ? [{ item, development: item.latestDevelopment }] : [])
    .sort((a, b) => b.development.evidence.day.localeCompare(a.development.evidence.day) || a.item.id.localeCompare(b.item.id));
  const recentDevelopments = developments.filter(({ development }) => development.evidence.day >= from);
  const trend = Array.from({ length: 6 }, (_, index) => {
    const start = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 6 + index, 1));
    const month = start.toISOString().slice(0, 7);
    return { month, label: new Intl.DateTimeFormat('en-AU', { month: 'short', timeZone: 'UTC' }).format(start), count: exact.filter(item => exactDay(item)!.startsWith(month) && exactDay(item)! <= day).length };
  });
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
        <div className={styles.panelHead}><div><h2 id="disclosure-head">New disclosures</h2><p>{recent.length} with an exact date in the {mode === 'pilot' ? 'pilot’s last' : 'last'} 30 days</p></div><a {...link(archive)}>All incidents <span aria-hidden="true">↗</span></a></div>
        {!latestReports.length && <p className={styles.empty}>The snapshot has no dated disclosures in this period.</p>}
        {latestReports.length > recent.length && <p className={styles.empty}>Records with an uncertain disclosure date are labelled below and excluded from the exact count.</p>}
        {!latestReports.length && ordered.length > 0 && <h3 className={styles.archiveLabel}>From the archive</h3>}
        {ordered.length > 0 && <ul className={styles.records}>
          {ordered.slice(0, 5).map(item => <li key={item.id}><a {...link(incidentView(item.id))}>
            <div><strong>{item.name}</strong><small>{[...item.countries.map(code => countries.find(country => country.code === code)?.name ?? code), ...item.sectors].join(' · ') || 'Geography and sector unknown'}</small></div>
            <span className={styles.when}><RecordDate record={item} /><span aria-hidden="true">↗</span></span>
          </a></li>)}
        </ul>}
      </section>
      <OfficialSourceLeads />
      <section className={`${styles.panel} ${styles.developmentPanel}`} aria-labelledby="developments-head">
        <div className={styles.panelHead}><div><h2 id="developments-head">Material developments</h2><p>Reviewed changes to impact, response or recovery</p></div></div>
        {!recentDevelopments.length && <p className={styles.empty}>{mode === 'pilot' ? 'Reviewed developments are unavailable in the pilot.' : 'No dated developments in the last 30 days.'}</p>}
        {!recentDevelopments.length && developments.length > 0 && <h3 className={styles.archiveLabel}>Earlier developments</h3>}
        {developments.length > 0 && <ul className={styles.records}>{(recentDevelopments.length ? recentDevelopments : developments).slice(0, 3).map(({ item, development }) => <li key={item.id}><a {...link(incidentView(item.id))}>
          <div><strong>{item.name}</strong><small className={styles.report}>{development.statement}</small></div>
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
        <p className={styles.chartNote}>{hasTrend ? 'Dash means no exactly dated record in the snapshot.' : 'No exactly dated disclosures in this six-month window.'} {exact.length} of {records.length} records have an exact disclosure date.</p>
      </section>
      </div></div>
  </section>;
}
