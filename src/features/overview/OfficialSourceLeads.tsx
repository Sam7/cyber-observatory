import { useEffect, useState } from 'react';
import { loadOfficialNotices } from '../../data/loadOfficialNotices';
import { productionFeed } from '../../data/loadProjection';
import { officialNoticeLink, officialSources, type OfficialNotices } from '../../domain/official-notices';
import type { ReactNode } from 'react';
import styles from './DailyOverview.module.css';

type State = { feed: OfficialNotices; delivery: 'live' | 'bundled' | 'fallback' } | 'loading' | 'unavailable';
const staleAfter = 48 * 60 * 60 * 1000;

export function OfficialSourceLeads({ now, coverageLink }: { now: number; coverageLink?: ReactNode }) {
  const [state, setState] = useState<State>('loading');
  useEffect(() => {
    const controller = new AbortController();
    const base = import.meta.env.BASE_URL;
    const endpoint = productionFeed(import.meta.env.VITE_OFFICIAL_NOTICES_URL, 'notices');
    const withTimeout = () => AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    async function load() {
      try {
        const feed = await loadOfficialNotices(base, endpoint, withTimeout());
        if (!controller.signal.aborted) setState({ feed, delivery: endpoint ? 'live' : 'bundled' });
      } catch {
        if (controller.signal.aborted) return;
        if (endpoint) {
          try {
            const feed = await loadOfficialNotices(base, undefined, withTimeout());
            if (!controller.signal.aborted) setState({ feed, delivery: 'fallback' });
            return;
          } catch {
            if (controller.signal.aborted) return;
          }
        }
        setState('unavailable');
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  const sources = typeof state === 'object' ? state.feed.sources : [];
  const notices = coverageLink ? [] : sources.flatMap(source => source.records.map(item => ({ ...item, source: source.id })))
    .sort((a, b) => b.day.localeCompare(a.day) || a.source.localeCompare(b.source) || a.id.localeCompare(b.id)).slice(0, 5);
  return <section className={styles.panel} aria-labelledby="official-source-heading">
    <div className={styles.panelHead}><div>
      <h2 id="official-source-heading">{coverageLink ? 'Official source freshness' : 'Official notices'}</h2>
      <p>{coverageLink ? 'Last successful checks for official notices' : 'Source notices · separate from reviewed incident counts'}</p>
    </div></div>
    {state === 'loading' && <p className={styles.empty} role="status">Loading official sources…</p>}
    {state === 'unavailable' && <p className={styles.empty} role="status">Official sources unavailable.</p>}
    {notices.length > 0 && <ul className={styles.records}>{notices.map(item => <li key={item.source + ':' + item.id}>
      <a href={officialNoticeLink(item.url, item.source)}><div><strong>{item.label}</strong><small>{officialSources[item.source]}</small></div>
        <time className={styles.when} dateTime={item.day}>{item.day}</time></a>
    </li>)}</ul>}
    {typeof state === 'object' && <>
      {!coverageLink && !notices.length && <p className={styles.empty}>No collected notices in this release.</p>}
      {state.delivery === 'bundled' && <p className={styles.chartNote}>Showing the bundled notice release.</p>}
      {state.delivery === 'fallback' && <p className={styles.chartNote}>Live notices unavailable. Showing the bundled release.</p>}
      <dl className={styles.sourceHealth}>{sources.map(source => {
        const stale = source.lastSuccess && now - Date.parse(source.lastSuccess) > staleAfter;
        return <div key={source.id}><dt>{officialSources[source.id]}</dt><dd>
          {source.lastSuccess ? <>Last success <time dateTime={source.lastSuccess}>{source.lastSuccess.slice(0, 10)} UTC</time></> : 'No successful check'}
          {source.status === 'error' ? ' · latest check failed' : stale ? ' · stale' : ''}
          {' · checked '}<time dateTime={source.checkedAt}>{source.checkedAt.slice(0, 10)} UTC</time>
        </dd></div>;
      })}</dl>
    </>}
    {coverageLink}
  </section>;
}
