import { CoverageSchema } from './publication.ts';
import { z } from 'zod';
import { DateRangeSchema, DevelopmentKindSchema, EvidenceSchema, IncidentSchema, SectorSchema, SourceSchema } from './schema.ts';
const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/);
const EvidenceSummarySchema = z.strictObject({ id, day: z.iso.date(), publisher: z.string().min(1), title: EvidenceSchema.shape.title });
const DevelopmentSchema = z.strictObject({ id, kind: DevelopmentKindSchema, statement: z.string().trim().min(1), evidence: EvidenceSummarySchema });
export const PublishedIndexIncidentSchema = z.strictObject({
  id, disclosure: DateRangeSchema.nullable(),
  latestEvidence: EvidenceSummarySchema.optional(),
  latestDevelopment: DevelopmentSchema.optional(),
  developments: z.array(DevelopmentSchema).refine(items => new Set(items.map(item => item.id)).size === items.length, 'Duplicate development').optional(),
  organisations: z.array(z.strictObject({ id, name: z.string().trim().min(1), role: z.enum(['victim', 'supplier', 'downstream', 'responder', 'other']), sector: SectorSchema.optional() })),
  geographies: z.array(z.strictObject({ role: z.enum(['headquarters', 'affected_geography', 'incident_location', 'actor_association', 'infrastructure_location']), country: z.string().regex(/^[A-Z]{2}$/), region: z.string().regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/).nullable() })),
});
export const PublishedIndexSchema = z.strictObject({ schemaVersion: z.literal(1), incidents: z.array(PublishedIndexIncidentSchema).min(1) });
export const PublishedDetailsSchema = z.strictObject({ schemaVersion: z.literal(1), incidents: z.array(IncidentSchema).min(1), evidence: z.array(EvidenceSchema), sources: z.array(SourceSchema) });
export const PublishedManifestSchema = z.strictObject({
  schemaVersion: z.literal(1), datasetVersion: z.string().regex(/^[a-f0-9]{64}$/), generatedAt: z.iso.datetime({ offset: true }),
  coverage: CoverageSchema,
  assets: z.strictObject({ index: z.string().regex(/^index-[a-f0-9]{64}\.json$/), details: z.string().regex(/^details-[a-f0-9]{64}\.json$/) }),
  removals: z.array(z.unknown()).length(0),
});
export type PublishedManifest = z.infer<typeof PublishedManifestSchema>;
export type PublishedIndex = z.infer<typeof PublishedIndexSchema>;
export type PublishedDetails = z.infer<typeof PublishedDetailsSchema>;

export function incidentActivityDay(incident: Pick<PublishedIndex['incidents'][number], 'disclosure' | 'developments' | 'latestDevelopment'>): string {
  const disclosure = incident.disclosure?.latest ?? incident.disclosure?.earliest ?? '';
  const updates = incident.developments ?? (incident.latestDevelopment ? [incident.latestDevelopment] : []);
  return updates.reduce((latest, update) => update.evidence.day > latest ? update.evidence.day : latest, disclosure);
}
