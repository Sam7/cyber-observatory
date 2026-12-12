import { createHash } from 'node:crypto';
import { SaxesParser } from 'saxes';

const feedUrl = 'https://www.ncsc.govt.nz/rss/news/';
const fields = new Set(['title', 'link', 'guid', 'pubDate', 'description']);
type Field = 'title' | 'link' | 'guid' | 'pubDate' | 'description';
type Item = Partial<Record<Field, string>>;
function parseFeedDate(value: string): string {
  const match = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(value);
  if (!match) throw new Error('Invalid item date');
  const [, weekday, day, month, year, hour, minute, second, sign, offsetHour, offsetMinute] = match;
  const offset = (Number(offsetHour) * 60 + Number(offsetMinute)) * (sign === '+' ? 1 : -1);
  const time = Date.parse(value);
  if (Number(offsetHour) > 23 || Number(offsetMinute) > 59 || !Number.isFinite(time)) throw new Error('Invalid item date');
  const local = new Date(time + offset * 60_000);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  if (local.getUTCFullYear() !== Number(year) || local.getUTCMonth() !== months.indexOf(month) || local.getUTCDate() !== Number(day) || local.getUTCHours() !== Number(hour) || local.getUTCMinutes() !== Number(minute) || local.getUTCSeconds() !== Number(second) || days[local.getUTCDay()] !== weekday) throw new Error('Invalid item date');
  return new Date(time).toISOString();
}

/** Extract only bounded metadata. Feed items are discovery leads, never incidents. */
export function parseNcscNews(bytes: Uint8Array) {
  if (bytes.byteLength > 1_000_000) throw new Error('Feed exceeds size limit');
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const parser = new SaxesParser(); const stack: string[] = [];
  const items: { sourceRecordId: string; url: string; title: string; publishedAt: string; descriptionHash: string | null }[] = [];
  let item: Item | null = null; let field: Field | null = null; let sawChannel = false;
  parser.on('doctype', () => { throw new Error('Feed must not contain a doctype'); });
  parser.on('opentag', tag => {
    stack.push(tag.name);
    if (stack.length > 32) throw new Error('Feed nesting exceeds limit');
    if (stack.join('/') === 'rss/channel') sawChannel = true;
    if (tag.name === 'item') {
      if (stack.join('/') !== 'rss/channel/item' || item) throw new Error('Unexpected item structure');
      item = {};
    } else if (item && stack.length === 4 && fields.has(tag.name)) {
      field = tag.name as Field;
      if (field in item) throw new Error('Duplicate item field');
      item[field] = '';
    } else if (field && field !== 'description') throw new Error('Nested item metadata is not supported');
  });
  const append = (text: string) => {
    if (item && field) {
      item[field] = (item[field] ?? '') + text;
      if (item[field]!.length > (field === 'description' ? 200_000 : 4096)) throw new Error('Feed field exceeds size limit');
    }
  };
  parser.on('text', append); parser.on('cdata', append);
  parser.on('closetag', tag => {
    if (field === tag.name && stack.length === 4) field = null;
    if (tag.name === 'item') {
      if (!item || items.length >= 250) throw new Error('Too many or invalid feed items');
      const title = item.title?.trim(); const rawLink = item.link?.trim(); const guid = item.guid?.trim(); const date = item.pubDate?.trim();
      if (!title || !rawLink || !guid || !date || [...title].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) throw new Error('Missing or invalid item metadata');
      const url = new URL(rawLink);
      if (url.protocol !== 'https:' || url.hostname !== 'www.ncsc.govt.nz' || url.port || url.username || url.password || url.search || url.hash || !url.pathname.startsWith('/news/') || guid !== url.href) throw new Error('Unexpected item identity or URL');
      const descriptionHash = item.description === undefined ? null : createHash('sha256').update(item.description).digest('hex');
      items.push({ sourceRecordId: `ncsc-news-${createHash('sha256').update(guid).digest('hex')}`, url: url.href, title, publishedAt: parseFeedDate(date), descriptionHash });
      item = null;
    }
    stack.pop();
  });
  parser.write(xml).close();
  if (!sawChannel || !items.length || new Set(items.map(item => item.sourceRecordId)).size !== items.length) throw new Error('Empty or duplicate feed');
  items.sort((a, b) => a.sourceRecordId.localeCompare(b.sourceRecordId));
  return { source: { id: 'nz-ncsc-news', url: feedUrl, rights: 'Crown copyright; CC BY 4.0 subject to source exclusions' }, items, status: 'discovery_only' as const };
}
