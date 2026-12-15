import { z } from 'zod';

export const ProjectionManifestSchema = z.strictObject({
  version: z.literal(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
