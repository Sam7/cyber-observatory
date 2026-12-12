import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildIncidentPages } from '../../ingestion/publication/static-pages';
import { syntheticPublishedSnapshot } from '../fixtures/published';

const digest = (s: string) => createHash('sha256').update(s).digest('hex');
describe('static incident pages', () => {
  it('writes generated pages from a verified snapshot in a separate build directory', () => {
    const root = mkdtempSync(join(tmpdir(), 'observatory-static-test-'));
    try {
      const data = join(root, 'dist', 'data'); mkdirSync(data, { recursive: true });
      const snapshot = syntheticPublishedSnapshot();
      writeFileSync(join(data, 'manifest.json'), JSON.stringify(snapshot.manifest));
      for (const [name, body] of Object.entries(snapshot.assets)) writeFileSync(join(data, name), body);
      execFileSync(process.execPath, [resolve('scripts/generate-incident-pages.mjs')], { cwd: root });
      const html = readFileSync(join(root, 'dist', 'incidents', 'incident-example-incident-record', 'index.html'), 'utf8');
      expect(html).toContain('Synthetic incident for browser testing.');
      expect(html).toContain('og:description');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  it('links each assertion to its own evidence and preserves impact uncertainty', () => {
    const snapshot = syntheticPublishedSnapshot();
    const details = JSON.parse(snapshot.assets[snapshot.manifest.assets.details]);
    details.sources.push({ id: 'source-two', name: 'Second source', url: 'https://example.org/' });
    details.evidence.push({ ...details.evidence[0], id: 'evidence-two', sourceId: 'source-two', url: 'https://example.org/second' });
    details.incidents[0].claims[0].evidenceIds = ['evidence-two'];
    const text = `${JSON.stringify(details)}\n`; const detailsName = `details-${digest(text)}.json`;
    const manifest = { ...snapshot.manifest, assets: { ...snapshot.manifest.assets, details: detailsName } };
    const indexHash = manifest.assets.index.slice(6, -5); const detailsHash = digest(text);
    manifest.datasetVersion = digest(`${JSON.stringify({ indexHash, detailsHash, coverage: manifest.coverage, removals: manifest.removals })}\n`);
    const html = buildIncidentPages(manifest, { ...snapshot.assets, [detailsName]: text })['incident-example-incident-record'];
    expect(html).toContain('Disclosure</dt><dd>2024-01-01 <span class="references">Evidence: <a href="#source-1"');
    expect(html).toContain('Synthetic incident for browser testing. <span class="references">Evidence: <a href="#source-2"');
    expect(html).toContain('Affected geography: AU-NSW <span class="references">Evidence: <a href="#source-1"');
    expect(html).toContain('id="source-2"><a href="https://example.org/second"');
    expect(html).toContain('100–200 records · estimated');
    expect(html).toContain('Not established · unknown');
  });
  it('renders snapshot context and source links with safe escaping, and rejects corrupt assets', () => {
    const snapshot = syntheticPublishedSnapshot();
    const index = JSON.parse(snapshot.assets[snapshot.manifest.assets.index]);
    index.incidents[0].organisations[0].name = '<img src=x onerror=alert(1)> & "test"';
    const text = `${JSON.stringify(index)}\n`;
    const indexName = `index-${digest(text)}.json`;
    const manifest = { ...snapshot.manifest, assets: { ...snapshot.manifest.assets, index: indexName } };
    const indexHash = digest(text); const detailsHash = manifest.assets.details.slice(8, -5);
    manifest.datasetVersion = digest(`${JSON.stringify({ indexHash, detailsHash, coverage: manifest.coverage, removals: manifest.removals })}\n`);
    const pages = buildIncidentPages(manifest, { ...snapshot.assets, [indexName]: text });
    const html = pages['incident-example-incident-record'];
    expect(html).toContain('<meta property="og:title"');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;test&quot;');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('https://example.org/notice');
    expect(html).toContain('Synthetic test coverage');
    expect(html).toContain('2024-01-04');
    expect(() => buildIncidentPages(manifest, { ...snapshot.assets, [indexName]: '{}' })).toThrow('asset hash');
  });
});
