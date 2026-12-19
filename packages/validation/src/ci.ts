// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

export const ciRepository = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/(?!\.{1,2}$)[a-zA-Z0-9_.-]{1,100}$/)
  .meta({ example: 'example/project' });

export const ciSettingsSchema = z.strictObject({
  revision: z.number().int().min(0).max(2147483646),
  enabled: z.boolean(),
  repositories: z.array(ciRepository).max(50),
});

export const ciUpdateSchema = ciSettingsSchema.extend({
  replaceLegacy: z.boolean(),
  configureDefaults: z.boolean(),
}).refine(s => !s.enabled || s.repositories.length > 0)
  .refine(s => new Set(s.repositories.map(name => name.toLowerCase())).size === s.repositories.length);
