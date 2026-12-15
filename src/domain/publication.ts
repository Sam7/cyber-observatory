import { z } from 'zod';
import type { ClaimSchema, EvidenceSchema } from './schema';

export const developmentLabels = { impact: 'Impact update', response: 'Response update', recovery: 'Recovery update', correction: 'Correction' };

/** Coverage is a statement about the snapshot, not a list of every affected country. */
export const CoverageSchema = z.strictObject({
  description: z.string().trim().min(1),
  countries: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1).refine(countries => new Set(countries).size === countries.length, 'Duplicate coverage country'),
});

/** The current map and selectors support published ANZ coverage only. */
export function hasSupportedCoverage(countries: readonly string[]): boolean {
  return countries.every(country => country === 'AU' || country === 'NZ');
}

/** An exact document publication date is distinct from when we retrieved it or when the incident changed. */
export function latestDatedEvidence(ids: readonly string[], evidence: ReadonlyMap<string, z.infer<typeof EvidenceSchema>>, sourceNames: ReadonlyMap<string, string>) {
  const latest = ids.flatMap(id => {
    const item = evidence.get(id);
    return item?.published?.earliest && item.published.earliest === item.published.latest ? [{ item, day: item.published.earliest }] : [];
  }).sort((a, b) => b.day.localeCompare(a.day) || a.item.id.localeCompare(b.item.id))[0];
  if (!latest) return undefined;
  const publisher = sourceNames.get(latest.item.sourceId);
  if (!publisher) return undefined;
  return { id: latest.item.id, day: latest.day, publisher, ...(latest.item.title ? { title: latest.item.title } : {}) };
}

/** Only an explicitly classified, confirmed assertion can appear as a material development. */
export function materialDevelopments(claims: readonly z.infer<typeof ClaimSchema>[], evidence: Parameters<typeof latestDatedEvidence>[1], sources: Parameters<typeof latestDatedEvidence>[2]) {
  const superseded = new Set(claims.map(claim => claim.supersedesClaimId));
  return claims.flatMap(claim => {
    if (!claim.development || claim.status !== 'confirmed' || superseded.has(claim.id)) return [];
    const document = latestDatedEvidence(claim.evidenceIds, evidence, sources);
    return document ? [{ id: claim.id, kind: claim.development, statement: claim.statement, evidence: document }] : [];
  }).sort((a, b) => b.evidence.day.localeCompare(a.evidence.day) || a.id.localeCompare(b.id));
}

export function latestMaterialDevelopment(...input: Parameters<typeof materialDevelopments>) {
  return materialDevelopments(...input)[0];
}
