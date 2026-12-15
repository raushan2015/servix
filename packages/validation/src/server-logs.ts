// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** My Server › Settings › Logs. */
const sourceId = z.string().min(1).max(600).regex(/^[^\n\r\0]+$/, 'Invalid log source').meta({ example: 'unit:nginx.service' });
export const logEntriesQuery = z.object({
  source: sourceId.optional(),
  level: z.enum(['debug', 'info', 'warning', 'error', 'critical']).optional(),
  q: z.string().max(200).optional(),
  since: z.coerce.number().int().positive().optional(),
  until: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(10).max(5000).default(500),
});
export const logSourceSchema = z.object({ source: sourceId });
export const logCustomPathSchema = z.object({ path: z.string().trim().min(2).max(500).regex(/^\/[^\n\r\0]*$/, 'An absolute path').meta({ example: '/opt/app/app.log' }).refine((p) => !p.includes('..'), 'No ..') });
