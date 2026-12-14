import { z } from 'zod';
import { CanonicalDatasetSchema } from '../../src/domain/schema.ts';
import { fingerprintDataset } from '../publication/eligibility.ts';
import { buildIdentityIndex } from './candidates.ts';
import { createHash } from 'node:crypto';

const feedSchema = z.object({ version: z.literal(1), sources: z.array(z.object({
  id: z.enum(['nz-ncsc-news', 'nsw-ipc-notices']),
  records: z.array(z.object({ id: z.string().min(1), day: z.iso.date(), label: z.string().min(1), url: z.url().refine(value => { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password; }) })),
})) });

/** Durable review input for the same canonical identities used by research intake. No automatic promotion. */
export function buildSourceReview(rawFeed: unknown, rawDataset: unknown) {
  const feed = feedSchema.parse(rawFeed);
  const dataset = CanonicalDatasetSchema.parse(rawDataset);
  const match = buildIdentityIndex(dataset);
  const seen = new Set<string>();
  const leads = feed.sources.flatMap(source => source.records.map(record => {
    const id = createHash('sha256').update(JSON.stringify([source.id, record.id])).digest('hex');
    if (seen.has(id)) throw new Error('Duplicate source record');
    seen.add(id);
    const matches = match({ names: source.id === 'nsw-ipc-notices' ? [record.label] : [], title: source.id === 'nz-ncsc-news' ? record.label : undefined, evidence: [{ sourceId: source.id, sourceRecordId: record.id, url: record.url }] });
    return { id, sourceId: source.id, sourceRecordId: record.id, publishedDay: record.day, label: record.label, url: record.url, identityScope: 'document' as const, status: 'review_required' as const, ...matches };
  })).sort((a,b) => b.publishedDay.localeCompare(a.publishedDay) || a.id.localeCompare(b.id));
  return { version: 1, baseSnapshot: fingerprintDataset(dataset), leads };
}
