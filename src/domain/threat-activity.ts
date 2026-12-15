import { z } from 'zod';

const country = z.string().regex(/^[A-Z]{3}$/);
const distribution = z.strictObject({
  direction: z.enum(['origin', 'target']),
  days: z.union([z.literal(7), z.literal(30)]),
  from: z.iso.date(),
  to: z.iso.date(),
  observedThrough: z.iso.datetime().optional(),
  rows: z.array(z.strictObject({ country, share: z.number().min(0).max(100) })).min(1).max(250),
}).refine(item =>
  Date.parse(item.to) - Date.parse(item.from) === (item.days - 1) * 86_400_000
  && (!item.observedThrough || item.observedThrough.slice(0, 10) === item.to)
  && new Set(item.rows.map(row => row.country)).size === item.rows.length, 'Invalid country distribution');

/** The first public contract represents HTTP DDoS shares of mitigated requests only. */
export const ThreatActivitySchema = z.strictObject({
  version: z.literal(1),
  provider: z.literal('cloudflare-radar'),
  updatedAt: z.iso.datetime(),
  distributions: z.array(distribution).min(1).max(4),
}).refine(data =>
  new Set(data.distributions.map(item => item.direction + ':' + item.days)).size === data.distributions.length
  && data.distributions.every(item => item.to <= data.updatedAt.slice(0, 10)), 'Invalid activity release');

export type ThreatActivity = z.infer<typeof ThreatActivitySchema>;
