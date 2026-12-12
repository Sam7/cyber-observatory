import { z } from 'zod';

// This validates the legacy preview format only. It does not establish that a
// source supports a claim, that two records are distinct, or that publication is allowed.
const text = z.string().trim().min(1);
const httpsUrl = z.url().refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Expected HTTPS URL without credentials');
const country = z.string().regex(/^[A-Z]{3}$/, 'Expected a three-letter country code');
const EvidenceSchema = z.strictObject({ url: httpsUrl, type: text, label: text });
const IncidentSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9._:-]*$/),
  organisation: text,
  disclosed: z.iso.date(),
  detected: z.iso.date().nullable(),
  sector: text,
  kind: text,
  summary: text,
  status: z.enum(['confirmed', 'claimed', 'reported', 'disputed', 'retracted']),
  impact: z.strictObject({ value: z.number().finite().nonnegative(), unit: text, qualifier: text }).nullable(),
  actor: text.nullable(),
  origin: country.nullable(),
  origin_evidence: text.nullable(),
  countries: z.array(country).min(1),
  location: z.strictObject({
    label: text,
    coordinates: z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)]),
    precision: z.literal('organisation_city'),
  }).nullable(),
  evidence: z.array(EvidenceSchema).min(1),
}).superRefine((record, context) => {
  if (record.origin && !record.origin_evidence) {
    context.addIssue({ code: 'custom', path: ['origin_evidence'], message: 'Actor origin requires an evidence reference' });
  }
  if (new Set(record.countries).size !== record.countries.length) {
    context.addIssue({ code: 'custom', path: ['countries'], message: 'Country associations must be unique' });
  }
});

export const PilotDatasetSchema = z.strictObject({
  as_of: z.iso.date(),
  coverage: z.record(country, z.enum(['pilot', 'incidental'])),
  incidents: z.array(IncidentSchema).min(1, 'Pilot snapshot must not be empty'),
}).superRefine((dataset, context) => {
  const seen = new Set<string>();
  dataset.incidents.forEach((record, index) => {
    if (seen.has(record.id)) context.addIssue({ code: 'custom', path: ['incidents', index, 'id'], message: 'Duplicate pilot record ID' });
    seen.add(record.id);
    if (record.disclosed > dataset.as_of) context.addIssue({ code: 'custom', path: ['incidents', index, 'disclosed'], message: 'Disclosure follows snapshot date' });
  });
});

export type PilotDataset = z.infer<typeof PilotDatasetSchema>;
