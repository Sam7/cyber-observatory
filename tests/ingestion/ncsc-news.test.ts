import { describe, expect, it } from 'vitest';
import { parseNcscNews } from '../../ingestion/sources/ncsc-news';

const item = (url: string) => `<item><title>Example &amp; update</title><link>${url}</link><description><![CDATA[<script>not executed</script>]]></description><pubDate>Fri, 04 Dec 2026 09:00:00 +1300</pubDate><guid>${url}</guid></item>`;
const feed = (contents: string) => new TextEncoder().encode(`<?xml version="1.0"?><rss version="2.0"><channel>${contents}</channel></rss>`);
const url = 'https://www.ncsc.govt.nz/news/example/';

describe('NCSC news discovery', () => {
  it('extracts stable metadata without treating a news item as an incident', () => {
    const result = parseNcscNews(feed(item(url)));
    expect(result).toEqual(parseNcscNews(feed(item(url))));
    expect(result).toMatchObject({ status: 'discovery_only', items: [{ url, title: 'Example & update', publishedAt: '2026-12-03T20:00:00.000Z' }] });
    expect(JSON.stringify(result)).not.toContain('<script>');
    expect(result.items[0].descriptionHash).toMatch(/^[a-f0-9]{64}$/);
    expect(parseNcscNews(feed(item(url).replace('not executed', 'revised'))).items[0].descriptionHash).not.toBe(result.items[0].descriptionHash);
  });
  it('rejects external entities, unsafe links and duplicate identities', () => {
    expect(() => parseNcscNews(new TextEncoder().encode(`<!DOCTYPE rss [<!ENTITY xxe SYSTEM "file:///secret">]><rss><channel>${item(url)}</channel></rss>`))).toThrow('doctype');
    expect(() => parseNcscNews(feed(item('https://example.org/news/example/')))).toThrow('URL');
    expect(() => parseNcscNews(feed(item(url) + item(url)))).toThrow('duplicate');
    expect(() => parseNcscNews(feed(item(url).replace('Fri, 04 Dec 2026 09:00:00 +1300', 'unknown')))).toThrow('date');
    expect(() => parseNcscNews(feed(item(url).replace('Fri, 04 Dec 2026 09:00:00 +1300', 'Fri, 31 Feb 2026 09:00:00 +1300')))).toThrow('date');
  });
});
