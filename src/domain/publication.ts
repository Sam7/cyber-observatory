import { z } from 'zod';

/** Coverage is a statement about the snapshot, not a list of every affected country. */
export const CoverageSchema = z.strictObject({
  description: z.string().trim().min(1),
  countries: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1).refine(countries => new Set(countries).size === countries.length, 'Duplicate coverage country'),
});

/** The current map and selectors support published ANZ coverage only. */
export function hasSupportedCoverage(countries: readonly string[]): boolean {
  return countries.every(country => country === 'AU' || country === 'NZ');
}
