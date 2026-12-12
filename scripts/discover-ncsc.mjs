import { fetchSource } from '../ingestion/http/fetch.ts';
import { parseNcscNews } from '../ingestion/sources/ncsc-news.ts';
import { recordNcscObservations } from '../ingestion/sources/ncsc-ledger.ts';

if (process.argv.length > 3 || (process.argv[2] && !['--json', '--record'].includes(process.argv[2]))) {
  console.error('Usage: npm run data:discover:ncsc -- [--json | --record]'); process.exitCode = 2;
} else try {
  const response = await fetchSource('https://www.ncsc.govt.nz/rss/news/', {
    allowedHosts: ['www.ncsc.govt.nz'], maxBytes: 1_000_000, timeoutMs: 15_000,
    maxRedirects: 0, maxRetries: 0, allowedContentTypes: ['application/rss+xml'],
  });
  const result = parseNcscNews(response.body);
  const output = process.argv[2] === '--record' ? await recordNcscObservations('data/private/ncsc', response.body, new Date().toISOString()) : process.argv[2] === '--json' ? result : { source: result.source, records: result.items.length, status: result.status, publication: 'not_authorised' };
  console.log(JSON.stringify(output, null, 2));
} catch (error) {
  console.error(`NCSC discovery failed: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1;
}
