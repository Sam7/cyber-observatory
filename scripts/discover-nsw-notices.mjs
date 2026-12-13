import { fetchSource } from '../ingestion/http/fetch.ts';
import { nswNoticesUrl, parseNswNotices } from '../ingestion/sources/nsw-ipc-notices.ts';

try {
  const response = await fetchSource(nswNoticesUrl, {
    allowedHosts: ['www.ipc.nsw.gov.au'], allowedContentTypes: ['text/html'], maxBytes: 500_000,
    timeoutMs: 12_000, maxRedirects: 0, maxRetries: 0,
  });
  const notices = parseNswNotices(response.body);
  console.log(`## Australian public agency notices (NSW)\n\n[Official notification register](${nswNoticesUrl})\n\nRead ${notices.length} listed notices at ${new Date().toISOString()}. Dates are the register's notice dates. A notice can cover several events, including non-cyber breaches.\n`);
  for (const { day, agency } of notices.slice(0, 12)) console.log(`- ${day} · ${agency}`);
} catch (error) {
  console.error(`NSW notification discovery failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
