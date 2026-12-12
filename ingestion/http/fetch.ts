/** Bounded retrieval for approved, fixed source hosts. Payloads are always untrusted. */
export interface FetchPolicy {
  allowedHosts: readonly string[];
  maxBytes: number;
  timeoutMs: number;
  maxRedirects: number;
  maxRetries: number;
  allowedContentTypes: readonly string[];
}
export type FetchResult = { url: string; status: 200 | 304; body: Uint8Array; etag: string | null; lastModified: string | null; contentType: string | null };
type Dependencies = { fetch: typeof fetch; sleep: (milliseconds: number) => Promise<void> };
const defaults: Dependencies = { fetch: globalThis.fetch, sleep: ms => new Promise(resolve => setTimeout(resolve, ms)) };

function validateUrl(value: string, allowedHosts: readonly string[]): URL {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowedHosts.includes(url.hostname.toLowerCase())) {
    throw new Error('Source URL is not an allowed HTTPS host');
  }
  url.hash = '';
  return url;
}
function validPolicy(policy: FetchPolicy): void {
  if (!policy.allowedHosts.length || !policy.allowedContentTypes.length ||
      !Number.isSafeInteger(policy.maxBytes) || policy.maxBytes < 1 || policy.maxBytes > 20_000_000 ||
      !Number.isSafeInteger(policy.timeoutMs) || policy.timeoutMs < 1 || policy.timeoutMs > 120_000 ||
      !Number.isSafeInteger(policy.maxRedirects) || policy.maxRedirects < 0 || policy.maxRedirects > 5 ||
      !Number.isSafeInteger(policy.maxRetries) || policy.maxRetries < 0 || policy.maxRetries > 3) {
    throw new Error('Invalid source fetch policy');
  }
}
function retryDelay(response: Response, attempt: number): number {
  const retryAfter = response.headers.get('retry-after');
  if (!retryAfter) return Math.min(1000 * 2 ** attempt, 4000);
  const delay = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Math.max(0, Date.parse(retryAfter) - Date.now());
  if (!Number.isFinite(delay) || delay > 5000) throw new Error('Source requested a retry later; defer retrieval');
  return delay;
}
async function readBounded(response: Response, limit: number): Promise<Uint8Array> {
  const length = response.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > limit)) {
    await response.body?.cancel();
    throw new Error('Response exceeds size limit');
  }
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error('Response exceeds size limit'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}

/** Fetch only source-approved hosts, checking every redirect; retries are bounded. */
export async function fetchSource(input: string, policy: FetchPolicy, options: { etag?: string; lastModified?: string } = {}, dependencies: Dependencies = defaults): Promise<FetchResult> {
  validPolicy(policy);
  const initial = validateUrl(input, policy.allowedHosts);
  const headers = new Headers({ Accept: policy.allowedContentTypes.join(', '), 'User-Agent': 'CyberObservatory/0.1 (public source research)' });
  if (options.etag) headers.set('If-None-Match', options.etag);
  if (options.lastModified) headers.set('If-Modified-Since', options.lastModified);
  for (let attempt = 0; attempt <= policy.maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), policy.timeoutMs);
    let waitMs = Math.min(1000 * 2 ** attempt, 4000);
    try {
      let current = initial;
      let conditional = Boolean(options.etag || options.lastModified);
      const requestHeaders = new Headers(headers);
      for (let redirects = 0; ; redirects++) {
        let response: Response;
        try {
          response = await dependencies.fetch(current, { headers: requestHeaders, redirect: 'manual', signal: controller.signal });
        } catch (error) {
          if (attempt >= policy.maxRetries) throw error;
          break;
        }
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');
          await response.body?.cancel();
          if (!location || redirects >= policy.maxRedirects) throw new Error('Invalid or excessive source redirect');
          current = validateUrl(new URL(location, current).href, policy.allowedHosts);
          requestHeaders.delete('If-None-Match');
          requestHeaders.delete('If-Modified-Since');
          conditional = false;
          continue;
        }
        if ((response.status === 429 || response.status >= 500) && attempt < policy.maxRetries) {
          await response.body?.cancel();
          waitMs = retryDelay(response, attempt);
          break;
        }
        if (response.status !== 200 && response.status !== 304) {
          await response.body?.cancel();
          throw new Error(`Source returned HTTP ${response.status}`);
        }
        if (response.status === 304 && !conditional) throw new Error('Unexpected 304 without a matching conditional request');
        const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? null;
        if (response.status === 200 && (!contentType || !policy.allowedContentTypes.includes(contentType))) {
          await response.body?.cancel();
          throw new Error('Unexpected source content type');
        }
        return { url: current.href, status: response.status, body: response.status === 304 ? new Uint8Array() : await readBounded(response, policy.maxBytes), etag: response.headers.get('etag'), lastModified: response.headers.get('last-modified'), contentType };
      }
    } finally { clearTimeout(timer); }
    await dependencies.sleep(waitMs);
  }
  throw new Error('Source retrieval failed');
}
