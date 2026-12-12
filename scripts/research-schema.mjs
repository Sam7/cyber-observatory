import { writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { ResearchContributionSchema } from '../ingestion/research/schema.ts';
import { ResearchCandidateSchema } from '../ingestion/research/candidate.ts';
await writeFile('schemas/research-contribution.schema.json', `${JSON.stringify(z.toJSONSchema(ResearchContributionSchema), null, 2)}\n`);
await writeFile('schemas/research-candidate.schema.json', `${JSON.stringify(z.toJSONSchema(ResearchCandidateSchema), null, 2)}\n`);
