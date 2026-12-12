import { describe, expect, it, vi } from 'vitest';
import { fetchSource, type FetchPolicy } from '../../ingestion/http/fetch';
const policy: FetchPolicy = { allowedHosts: ['example.org'], maxBytes: 10, timeoutMs: 1000, maxRedirects: 1, maxRetries: 1, allowedContentTypes: ['application/json'] };
const ok = () => new Response('{"ok":1}', { status: 200, headers: { 'Content-Type': 'application/json', ETag: '"v1"' } });
const harness = (...responses: Response[]) => ({ fetch: vi.fn(async () => responses.shift() ?? ok()) as unknown as typeof fetch, sleep: vi.fn(async () => {}) });
describe('approved source retrieval', () => {
  it('bounds, validates and returns source metadata', async () => {
    const result = await fetchSource('https://example.org/feed', policy, {}, harness(ok()));
    expect(new TextDecoder().decode(result.body)).toBe('{"ok":1}');
    expect(result.etag).toBe('"v1"');
  });
  it('refuses arbitrary URLs and credential-bearing URLs before fetching', async () => {
    const dep = harness();
    for (const url of ['http://example.org/', 'https://attacker.test/', 'https://user:pass@example.org/', 'https://example.org:444/']) await expect(fetchSource(url, policy, {}, dep)).rejects.toThrow();
    expect(dep.fetch).not.toHaveBeenCalled();
  });
  it('checks redirect destinations before following', async () => {
    const dep = harness(new Response(null, { status: 302, headers: { Location: 'https://evil.test/' } }));
    await expect(fetchSource('https://example.org/', policy, {}, dep)).rejects.toThrow('allowed HTTPS');
    expect(dep.fetch).toHaveBeenCalledTimes(1);
  });
  it('limits redirect chains and declared response size', async () => {
    const dep = harness(new Response(null, { status: 302, headers: { Location: '/first' } }), new Response(null, { status: 302, headers: { Location: '/second' } }));
    await expect(fetchSource('https://example.org/', policy, {}, dep)).rejects.toThrow('excessive');
    await expect(fetchSource('https://example.org/', policy, {}, harness(new Response('x', { headers: { 'content-type': 'application/json', 'content-length': '999' } })))).rejects.toThrow('size limit');
  });
  it('rejects oversized streams and unsupported media types', async () => {
    await expect(fetchSource('https://example.org/', policy, {}, harness(new Response('12345678901', { headers: { 'content-type': 'application/json' } })))).rejects.toThrow('size limit');
    await expect(fetchSource('https://example.org/', policy, {}, harness(new Response('x', { headers: { 'content-type': 'text/html' } })))).rejects.toThrow('content type');
  });
  it('retries transient responses a bounded number of times', async () => {
    const dep = harness(new Response(null, { status: 503 }), ok());
    await fetchSource('https://example.org/', policy, {}, dep);
    expect(dep.fetch).toHaveBeenCalledTimes(2);
    expect(dep.sleep).toHaveBeenCalledWith(1000);
  });
  it('retries network failures and aborts requests at the timeout', async () => {
    const request = vi.fn().mockRejectedValueOnce(new TypeError('network error')).mockResolvedValueOnce(ok());
    const dep = { fetch: request as typeof fetch, sleep: vi.fn(async () => {}) };
    await expect(fetchSource('https://example.org/', policy, {}, dep)).resolves.toMatchObject({ status: 200 });
    expect(request).toHaveBeenCalledTimes(2);
    const hanging = vi.fn((_url: unknown, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    await expect(fetchSource('https://example.org/', { ...policy, timeoutMs: 5, maxRetries: 0 }, {}, { fetch: hanging as unknown as typeof fetch, sleep: async () => {} })).rejects.toThrow('aborted');
  });
  it('keeps the timeout active while reading the body', async () => {
    const streamFetch = vi.fn((_url: unknown, init: RequestInit) => Promise.resolve(new Response(new ReadableStream({
      start(controller) { init.signal?.addEventListener('abort', () => controller.error(new Error('body aborted'))); },
    }), { headers: { 'content-type': 'application/json' } })));
    await expect(fetchSource('https://example.org/', { ...policy, timeoutMs: 5, maxRetries: 0 }, {}, { fetch: streamFetch as unknown as typeof fetch, sleep: async () => {} })).rejects.toThrow('body aborted');
  });
  it('preserves an unchanged snapshot on 304 and sends conditional headers', async () => {
    const dep = harness(new Response(null, { status: 304 }));
    const result = await fetchSource('https://example.org/', policy, { etag: '"v1"' }, dep);
    expect(result.status).toBe(304);
    expect(result.body.byteLength).toBe(0);
    const args = vi.mocked(dep.fetch).mock.calls[0];
    expect((args[1]?.headers as Headers).get('if-none-match')).toBe('"v1"');
  });
  it('rejects unsolicited or redirected 304s and strips validators on redirect', async () => {
    await expect(fetchSource('https://example.org/', policy, {}, harness(new Response(null, { status: 304 })))).rejects.toThrow('Unexpected 304');
    const dep = harness(new Response(null, { status: 302, headers: { Location: '/new' } }), new Response(null, { status: 304 }));
    await expect(fetchSource('https://example.org/', policy, { etag: '"v1"' }, dep)).rejects.toThrow('Unexpected 304');
    expect((vi.mocked(dep.fetch).mock.calls[1][1]?.headers as Headers).has('if-none-match')).toBe(false);
  });
  it('respects short retry-after and defers longer delays', async () => {
    const dep = harness(new Response(null, { status: 429, headers: { 'retry-after': '3' } }), ok());
    await fetchSource('https://example.org/', policy, {}, dep);
    expect(dep.sleep).toHaveBeenCalledWith(3000);
    await expect(fetchSource('https://example.org/', policy, {}, harness(new Response(null, { status: 429, headers: { 'retry-after': '30' } })))).rejects.toThrow('defer');
  });
});
