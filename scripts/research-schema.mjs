import { writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { ResearchContributionSchema } from '../ingestion/research/schema.ts';
await writeFile('schemas/research-contribution.schema.json', `${JSON.stringify(z.toJSONSchema(ResearchContributionSchema), null, 2)}\n`);
