import { useState } from 'react';
import type { PublishedIndex } from '../../domain/published-snapshot';
import { chartDisclosurePeriods, disclosureDateQuality, type Grain } from './disclosure-periods';
import { publishedSectorCounts } from './published';
import type { ViewState } from './view';
import styles from './DisclosureTrend.module.css';

type Props = { records: PublishedIndex['incidents']; view: ViewState; cutoff: string };

export function DisclosureTrend({ records, view, cutoff }: Props) {
  const [grain, setGrain] = useState<Grain>('month');
  const [pagination, setPagination] = useState<{ records: Props['records']; pages: string[] }>({ records, pages: [] });
  const pages = pagination.records === records ? pagination.pages : [];
  const updatePages = (next: string[]) => setPagination({ records, pages: next });
  const { periods, earlierPage } = chartDisclosurePeriods(records, view, cutoff, grain, pages.at(-1));
  const quality = disclosureDateQuality(records);
  const sectors = publishedSectorCounts(records).sort((a, b) => b.count - a.count);
  const maximum = Math.max(1, ...periods.map(item => item.count ?? 0));
  return <div className={styles.analytics}>
    <section className={styles.chart} aria-labelledby="published-trend">
      <div className={styles.heading}>
        <div><h3 id="published-trend">Disclosures by {grain}</h3><p>{quality.exact} OF {records.length} SELECTED · EXACT DATES</p></div>
        <label>Group disclosures<select value={grain} onChange={event => {
          setGrain(event.target.value === 'week' ? 'week' : 'month');
          updatePages([]);
        }}><option value="month">Monthly</option><option value="week">Weekly</option></select></label>
      </div>
      {periods.length ? <>
        <p>A dash means there is no exact-date record for that period. {grain === 'week' && 'Weeks start on Monday. '}Partial periods are labelled.</p>
        <table className={styles.table}>
          <thead><tr><th scope="col">{grain === 'week' ? 'Week starting' : 'Month'}</th><th scope="col">Disclosures</th></tr></thead>
          <tbody>{periods.map(({ start, count, partial }) => {
            const period = grain === 'month' ? start.slice(0, 7) : start;
            return <tr key={start}>
              <th scope="row"><time dateTime={period}>{period}</time>{partial && <span className={styles.partial}>Partial period</span>}</th>
              <td><span className={styles.count}>
                <span className={styles.track} aria-hidden="true"><span style={{ width: `${(count ?? 0) / maximum * 100}%` }} /></span>
                {count ?? <abbr title="No exact-date record">—</abbr>}
              </span></td>
            </tr>;
          })}</tbody>
        </table>
        {(earlierPage || pages.length > 0) && <div className={styles.paging}>
          <button type="button" disabled={!earlierPage} onClick={() => { if (earlierPage) updatePages([...pages, earlierPage]); }}>Earlier periods</button>
          <button type="button" disabled={!pages.length} onClick={() => updatePages(pages.slice(0, -1))}>Later periods</button>
        </div>}
      </> : <p>No exact disclosure dates in this selection.</p>}
      <p>Coverage and review are incomplete, so these counts support no growth estimate.</p>
    </section>
    <div className={styles.breakdowns}>
      <section aria-labelledby="date-coverage-heading">
        <h3 id="date-coverage-heading">Disclosure date coverage</h3>
        <p>Only exact dates contribute to the time series.</p>
        <Breakdown total={records.length} rows={[
          ['Exact date', quality.exact], ['Date range', quality.range],
          ['Latest possible date only', quality.upperBound], ['Earliest possible date only', quality.lowerBound], ['Unknown date', quality.unknown],
        ]} />
      </section>
      <section aria-labelledby="published-sector">
        <h3 id="published-sector">Affected sectors</h3>
        <p>Counts use documented affected organisations. One incident can count toward several sectors.</p>
        {sectors.length ? <Breakdown total={records.length} rows={sectors.map(({ sector, count }) => [sector === '__unknown__' ? 'Sector not established' : sector, count])} /> : <p>No records in this selection.</p>}
      </section>
    </div>
  </div>;
}

function Breakdown({ total, rows }: { total: number; rows: [string, number][] }) {
  return <dl className={styles.breakdown}>{rows.map(([name, count]) => <div key={name}>
    <dt>{name}</dt>
    <dd><span className={styles.track} aria-hidden="true"><span style={{ width: `${count / Math.max(1, total) * 100}%` }} /></span><strong>{count} of {total}</strong></dd>
  </div>)}</dl>;
}
