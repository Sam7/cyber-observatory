import { z } from 'zod';
import { DevelopmentKindSchema, EvidenceSchema, IncidentTypeSchema } from '../../src/domain/schema.ts';

const id = z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/).max(160);
const note = z.string().trim().min(1).max(2000);
const day = z.iso.date();
const range = z.strictObject({ earliest: day.nullable(), latest: day.nullable() });
export const ResearchEvidenceSchema = z.strictObject({
  id, sourceId: id, sourceRecordId: note, url: z.string().max(2048).regex(/^https:\/\//),
  title: EvidenceSchema.shape.title, locator: EvidenceSchema.shape.locator,
  published: range.nullable(), observedAt: z.iso.datetime({ offset: true }),
});
const base = { id, evidenceIds: z.array(id).min(1).max(20), status: z.enum(['reported', 'claimed', 'disputed', 'retracted']), supersedesObservationId: id.optional() };
export const ResearchObservationSchema = z.discriminatedUnion('field', [
  z.strictObject({ ...base, field: z.enum(['disclosure', 'occurrence', 'detection']), value: range }),
  z.strictObject({ ...base, field: z.literal('impact'), value: z.strictObject({ metric: note, minimum: z.number().nonnegative().nullable(), maximum: z.number().nonnegative().nullable(), unit: note, qualifier: z.enum(['measured', 'estimated', 'reported', 'unknown']) }) }),
  z.strictObject({ ...base, field: z.literal('claim'), value: z.strictObject({ subject: note, statement: note, development: DevelopmentKindSchema.optional() }) }),
  z.strictObject({ ...base, field: z.literal('classification'), value: IncidentTypeSchema }),
]);
export const ResearchContributionSchema = z.strictObject({
  schemaVersion: z.literal(1), contributionId: id, taskId: id, incidentId: id,
  baseSnapshot: z.string().regex(/^[a-f0-9]{64}$/), runId: id, researchedAt: z.iso.datetime({ offset: true }),
  method: z.enum(['human', 'chatgpt', 'codex']), outcome: z.enum(['material_found', 'partial', 'no_material_found']),
  sources: z.array(z.strictObject({ id, name: note, url: z.string().max(2048).regex(/^https:\/\//) })).max(20),
  evidence: z.array(ResearchEvidenceSchema).max(20), observations: z.array(ResearchObservationSchema).max(30),
  questionsResolved: z.array(note).max(20), questionsUnresolved: z.array(note).max(20),
  sourceCategoriesChecked: z.array(note).min(1).max(20), concerns: z.array(note).max(20),
});
export type ResearchContribution = z.infer<typeof ResearchContributionSchema>;
