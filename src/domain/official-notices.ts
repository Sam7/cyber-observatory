import { z } from 'zod';

export const officialSources = {
  'nz-ncsc-news': 'New Zealand NCSC',
  'nsw-ipc-notices': 'NSW privacy notification register',
} as const;

const sourceId = z.enum(['nz-ncsc-news', 'nsw-ipc-notices']);
const notice = z.strictObject({
  id: z.string().min(1).max(512),
  day: z.iso.date(),
  label: z.string().trim().min(1).max(512),
  url: z.url({ protocol: /^https$/ }).max(2048),
});
const source = z.strictObject({
  id: sourceId,
  checkedAt: z.iso.datetime(),
  lastSuccess: z.iso.datetime().nullable(),
  status: z.enum(['ok', 'error']),
  records: z.array(notice).max(250),
});

export function officialNoticeLink(value: string, id: z.infer<typeof sourceId>): string | undefined {
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return;
  if (id === 'nz-ncsc-news' && url.hostname === 'www.ncsc.govt.nz' && url.pathname.startsWith('/news/')) return url.href;
  if (id === 'nsw-ipc-notices' && url.href === 'https://www.ipc.nsw.gov.au/privacy/MNDB-scheme/public-notifications') return url.href;
}

export const OfficialNoticesSchema = z.strictObject({ version: z.literal(1), sources: z.array(source).min(1).max(2) })
  .refine(feed => new Set(feed.sources.map(item => item.id)).size === feed.sources.length, 'Duplicate source')
  .refine(feed => feed.sources.every(item => {
    if (item.status === 'ok' && item.checkedAt !== item.lastSuccess) return false;
    if (item.lastSuccess && Date.parse(item.lastSuccess) > Date.parse(item.checkedAt)) return false;
    return new Set(item.records.map(record => record.id)).size === item.records.length
      && item.records.every(record => officialNoticeLink(record.url, item.id) && item.lastSuccess && record.day <= item.lastSuccess.slice(0, 10));
  }), 'Invalid source health or notice');

export type OfficialNotices = z.infer<typeof OfficialNoticesSchema>;
