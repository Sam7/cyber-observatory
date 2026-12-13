import { fetchSource } from '../ingestion/http/fetch.ts';
import { parseNcscNews } from '../ingestion/sources/ncsc-news.ts';
import { auditNcscCaptures } from '../ingestion/sources/ncsc-ledger.ts';
import { readNcscHealth, runNcscRecorded } from '../ingestion/sources/ncsc-health.ts';

if (process.argv.length > 3 || (process.argv[2] && !['--json', '--record', '--audit', '--health', '--leads'].includes(process.argv[2]))) {
  console.error('Usage: npm run data:discover:ncsc -- [--json | --record | --audit | --health | --leads]'); process.exitCode = 2;
} else if (process.argv[2] === '--audit' || process.argv[2] === '--health') {
  try { console.log(JSON.stringify(process.argv[2] === '--audit' ? await auditNcscCaptures('data/private/ncsc') : await readNcscHealth('data/private/ncsc'), null, 2)); }
  catch (error) { console.error(`NCSC inspection failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
} else try {
  const retrieve = () => fetchSource('https://www.ncsc.govt.nz/rss/news/', {
    allowedHosts: ['www.ncsc.govt.nz'], maxBytes: 1_000_000, timeoutMs: 15_000,
    maxRedirects: 0, maxRetries: 0, allowedContentTypes: ['application/rss+xml'],
  });
  if (process.argv[2] === '--record') {
    console.log(JSON.stringify(await runNcscRecorded('data/private/ncsc', async () => (await retrieve()).body, () => new Date().toISOString()), null, 2));
  } else {
  const response = await retrieve();
  const result = parseNcscNews(response.body);
  if (process.argv[2] === '--leads') {
    const leads = result.items.filter(item => /\b(?:cyber.?attack|breach|incident|ransomware)\b/i.test(item.title) && /^https:\/\/www\.ncsc\.govt\.nz\/news\/[a-z0-9/-]+$/i.test(item.url))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 12);
    const checkedAt = new Date().toISOString();
    console.log(`## New Zealand NCSC news discovery\n\nChecked ${result.items.length} feed entries at ${checkedAt}. These are source leads, not confirmed incidents or coverage counts.\n`);
    for (const item of leads) console.log(`- ${item.publishedAt.slice(0, 10)} · ${item.url}`);
    if (!leads.length) console.log('No titles matched the discovery terms in this feed response.');
  } else {
  const output = process.argv[2] === '--json' ? result : { source: result.source, records: result.items.length, status: result.status, publication: 'not_authorised' };
  console.log(JSON.stringify(output, null, 2));
  }
  }
} catch (error) {
  console.error(`NCSC discovery failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1;
}
