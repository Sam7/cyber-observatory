import { useEffect, useState } from 'react';
import { z } from 'zod';
import styles from './DailyOverview.module.css';

const names = { 'nz-ncsc-news': 'New Zealand NCSC', 'nsw-ipc-notices': 'NSW privacy notification register' };
const schema = z.object({ version: z.literal(1), sources: z.array(z.object({
  id: z.enum(['nz-ncsc-news', 'nsw-ipc-notices']), checkedAt: z.string(), lastSuccess: z.string().nullable(),
  status: z.enum(['ok', 'error']), records: z.array(z.object({ id: z.string(), day: z.string(), label: z.string(), url: z.string() })).max(250),
})).max(2) });
type Feed = z.infer<typeof schema>;
function safeLink(url: string, source: keyof typeof names) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return undefined;
    if (source === 'nz-ncsc-news' && parsed.hostname === 'www.ncsc.govt.nz' && parsed.pathname.startsWith('/news/')) return parsed.href;
    if (source === 'nsw-ipc-notices' && parsed.href === 'https://www.ipc.nsw.gov.au/privacy/MNDB-scheme/public-notifications') return parsed.href;
  } catch { return undefined; }
  return undefined;
}
export function OfficialSourceLeads() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(import.meta.env.BASE_URL + 'data/source-leads.json', { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error('Source feed unavailable'); return response.json(); })
      .then(data => setFeed(schema.parse(data)))
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  return <section className={styles.panel} aria-labelledby="official-source-heading">
    <div className={styles.panelHead}><div><h2 id="official-source-heading">Automatically collected notices</h2><p>Official source leads · not confirmed cyber incidents or included in incident counts.</p></div></div>
    {failed ? <p role="status">Source feed unavailable.</p> : !feed ? <p role="status">Loading official notices…</p> : !feed.sources.length ? <p>Awaiting the first automated source collection.</p> : feed.sources.map(source => <div key={source.id}>
      <h3>{names[source.id]}</h3>
      <p>{source.status === 'error' ? 'Latest check failed; retained results may be stale. ' : ''}{source.lastSuccess ? 'Last successful check: ' + source.lastSuccess.slice(0, 10) + ' UTC.' : 'No successful check yet.'}</p>
      {source.records.length ? <ul className={styles.records}>{source.records.slice(0, 12).map(item => {
        const href = safeLink(item.url, source.id);
        return <li key={item.id}>{href ? <a href={href}><div><strong>{item.label}</strong><small>{item.day} · Official source</small></div><span aria-hidden="true">↗</span></a> : <span>{item.day} · {item.label}</span>}</li>;
      })}</ul> : <p>No collected notices available.</p>}
    </div>)}
  </section>;
}
