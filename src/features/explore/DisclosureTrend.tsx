import { useState } from 'react';
import type { PublishedIndex } from '../../domain/published-snapshot';
import { publishedMonthlyCounts, publishedWeeklyCounts } from './published';

export function DisclosureTrend({ records }: { records: PublishedIndex['incidents'] }) {
  const [grain, setGrain] = useState<'month' | 'week'>('month');
  const periods = grain === 'month' ? publishedMonthlyCounts(records).map(({ month, count }) => ({ period: month, count })) :
    publishedWeeklyCounts(records).map(({ week, count }) => ({ period: week, count }));
  const maximum = Math.max(1, ...periods.map(item => item.count));
  const dated = periods.reduce((total, item) => total + item.count, 0);
  return <section className="trend-panel" aria-labelledby="published-trend">
    <div className="list-heading"><h3 id="published-trend">Disclosures by {grain}</h3><span>{dated} OF {records.length} SELECTED</span></div>
    <label>Group disclosures <select value={grain} onChange={event => setGrain(event.target.value === 'week' ? 'week' : 'month')}>
      <option value="month">Monthly</option><option value="week">Weekly</option>
    </select></label>
    <p>Counts use exact disclosure dates. {grain === 'week' && 'Weeks start on Monday. '}Periods without matching records are omitted. Coverage and review can vary by period.</p>
    {periods.length ? <ul className="trend-list">{periods.map(({ period, count }) => <li key={period}>
      <time dateTime={period}>{period}</time><span className="trend-track" aria-hidden="true"><span style={{ width: String(count / maximum * 100) + '%' }} /></span><strong>{count}</strong>
    </li>)}</ul> : <p>No exact disclosure dates in this selection.</p>}
  </section>;
}
