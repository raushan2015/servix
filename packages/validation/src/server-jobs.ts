// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import { parseCron } from './cron.js';

/** My Server › Settings › Scheduled Jobs. */
export const jobCategory = z.enum(['backup', 'maintenance', 'updates', 'monitoring', 'docker', 'database', 'sync', 'reports', 'custom']);
const jobId = z.string().regex(/^[a-z0-9]{6,32}$/, 'Invalid job').meta({ example: 'k3x9p2q7' });
export const cronExpression = z
  .string()
  .trim()
  .max(120)
  .superRefine((v, ctx) => {
    try {
      parseCron(v);
    } catch (e) {
      ctx.addIssue({ code: 'custom', message: e instanceof Error ? e.message : 'Invalid schedule' });
    }
  });

export const jobSchema = z.object({
  id: jobId.optional(),
  name: z.string().trim().min(1, 'Give the job a name').max(80),
  description: z.string().trim().max(200).default(''),
  command: z.string().trim().min(1, 'Enter the command to run').max(4000).regex(/^[^\0]*$/, 'Invalid character').meta({ example: '/usr/local/bin/backup.sh' }),
  schedule: cronExpression,
  category: jobCategory.default('custom'),
  enabled: z.boolean().default(true),
});
export type JobInput = z.input<typeof jobSchema>;
export const jobIdSchema = z.object({ id: jobId });
export const jobEnableSchema = z.object({ id: jobId, enabled: z.boolean() });
export const jobRunsQuery = z.object({ id: z.string().min(1).max(64), limit: z.coerce.number().int().min(1).max(500).default(20) });
export const jobOutputQuery = z.object({ id: jobId, run: z.string().regex(/^\d{1,12}-\d{1,10}$/, 'Invalid run').meta({ example: '1769851800-48213' }) });
/** A JSON export from this page, or crontab lines. */
export const jobImportSchema = z.object({ text: z.string().min(1).max(512 * 1024) });
