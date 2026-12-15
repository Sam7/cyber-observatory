import { useEffect, useState } from 'react';
import { loadProjection, productionFeed } from '../../data/loadProjection';
import { ThreatActivitySchema, type ThreatActivity as Dataset } from '../../domain/threat-activity';
import countries from './countries.json';
import styles from './Geography.module.css';

const formatShare = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 });
const countryNames = new Map(countries.map(item => [item.code, item.name]));
export type ActivityView = { direction: 'origin' | 'target'; period: 7 | 30 };
type Props = {
  country: string;
  view: ActivityView;
  onViewChange: (view: ActivityView) => void;
  onCountryChange: (country: string) => void;
  onDistributionChange: (rows: { country: string; share: number }[]) => void;
};

export function ThreatActivity({ country, view, onViewChange, onCountryChange, onDistributionChange }: Props) {
  const [data, setData] = useState<Dataset | null | undefined>();
  const { direction, period } = view;
  const endpoint = productionFeed(import.meta.env.VITE_THREAT_ACTIVITY_URL, 'activity');
  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    loadProjection(endpoint, 'activity', AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
      .then(value => {
        const release = ThreatActivitySchema.parse(value);
        if (!controller.signal.aborted) setData(release);
      })
      .catch(() => { if (!controller.signal.aborted) setData(null); });
    return () => controller.abort();
  }, [endpoint]);
  const selected = data?.distributions.find(item => item.direction === direction && item.days === period);
  useEffect(() => {
    onDistributionChange(selected?.rows ?? []);
  }, [onDistributionChange, selected]);
  return <section className={styles.activity} aria-labelledby="activity-title">
    <h3 id="activity-title">Cloudflare Radar · HTTP DDoS</h3>
    {!endpoint || data === null ? <p role="status">Threat activity is unavailable. Incident geography remains available.</p> : data === undefined ? <p role="status">Loading threat activity…</p> : <>
      <div className={styles.activityFilters}>
        <label>Geography <select value={direction} onChange={event => onViewChange({ ...view, direction: event.target.value === 'origin' ? 'origin' : 'target' })}><option value="target">Target billing country</option><option value="origin">Traffic origin country</option></select></label>
        <label>Period <select value={period} onChange={event => onViewChange({ ...view, period: event.target.value === '30' ? 30 : 7 })}><option value="7">7 days</option><option value="30">30 days</option></select></label>
      </div>
      <p>Share of mitigated requests observed by Cloudflare. Top countries only.</p>
      <p>Release <time dateTime={data.updatedAt}>{data.updatedAt.slice(0, 10)} UTC</time>{Date.now() - Date.parse(data.updatedAt) > 48 * 3_600_000 && ' · stale'}</p>
      {selected ? <table>
        <caption>{selected.from} to {selected.to} UTC{selected.observedThrough && <> · Provider cutoff <time dateTime={selected.observedThrough}>{selected.observedThrough.slice(11, 16)} UTC</time></>}</caption>
        <thead><tr><th scope="col">Country</th><th scope="col">Share (%)</th></tr></thead>
        <tbody>{[...selected.rows].sort((a, b) => b.share - a.share || a.country.localeCompare(b.country)).map(row => <tr key={row.country}>
          <th scope="row">{countryNames.has(row.country)
            ? <button type="button" aria-pressed={country === row.country} onClick={() => onCountryChange(row.country)}>{countryNames.get(row.country)}</button>
            : row.country}</th>
          <td>{formatShare.format(row.share)}</td>
        </tr>)}</tbody>
      </table> : <p role="status">This direction and period are unavailable.</p>}
    </>}
    <p><a href="https://developers.cloudflare.com/radar/investigate/application-layer-attacks/">Cloudflare Radar methodology</a> · <a href="https://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC 4.0</a></p>
  </section>;
}
