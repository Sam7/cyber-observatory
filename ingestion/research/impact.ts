import type { z } from 'zod';
import type { ImpactSchema } from '../../src/domain/schema.ts';

/** An unknown qualifier does not establish a measurement, even if a bound is present. */
export function hasQuantifiedImpact(impacts: readonly z.infer<typeof ImpactSchema>[]) {
  return impacts.some(impact => impact.qualifier !== 'unknown' && (impact.minimum !== null || impact.maximum !== null));
}
