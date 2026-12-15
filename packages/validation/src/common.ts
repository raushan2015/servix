// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

export const idSchema = z.uuid('Invalid id');
/** User ids: database UUIDs (seeded users) or Better Auth ids (everyone who signed up) — random URL-safe strings. */
export const userIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, 'Invalid user');

export const pageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: idSchema.optional(),
});

/** `?fresh=true` reads again instead of answering from the cache. */
export const freshQuerySchema = z.object({ fresh: z.enum(['true', 'false']).optional().describe('true: read again instead of the cached answer') });

/** YYYY-MM-DD calendar date. */
export const dateOnlySchema = z.iso.date('Use YYYY-MM-DD');

export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex color like #1ea3fa');

export const labelsSchema = z.array(z.string().trim().min(1).max(30)).max(10);

/** Optimistic concurrency: the `updatedAt` the client last saw. */
export const versionSchema = z.iso.datetime().optional();
