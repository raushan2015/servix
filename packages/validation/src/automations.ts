// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import { parseCron } from './cron.js';

/** Settings › System & Maintenance › Automation. */

export const automationCategory = z.enum([
  'backup',
  'maintenance',
  'updates',
  'monitoring',
  'docker',
  'database',
  'sync',
  'reports',
  'custom',
]);

export const automationLanguage = z.enum(['sh', 'bash', 'python3', 'node']);

export const automationTriggerType = z.enum(['manual', 'cron', 'one_time', 'boot']);

export const automationCatchUpPolicy = z.enum(['skip', 'run_once', 'catch_up']);

export const automationOverlapPolicy = z.enum(['skip', 'queue', 'replace', 'parallel']);

export const automationRunStatus = z.enum([
  'queued',
  'running',
  'success',
  'failed',
  'timed_out',
  'cancelled',
  'interrupted',
  'skipped',
]);

export const automationNotificationChannel = z.enum(['in_app', 'email', 'telegram', 'monitoring']);

export const automationIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{3,47}$/, 'Invalid automation identifier')
  .meta({ example: 'k3x9p2q7ab12' });

export const automationRunIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{4,63}$/, 'Invalid run identifier')
  .meta({ example: '1769851800-48213' });

export const automationVersionIdSchema = z
  .string()
  .regex(/^v[0-9]+-[a-f0-9]{6,16}$/, 'Invalid version identifier')
  .meta({ example: 'v1-a1b2c3d4' });

export const automationEnvKeySchema = z
  .string()
  .regex(/^[A-Z_][A-Z0-9_]{0,63}$/, 'Variable names must start with A-Z or _ and use uppercase letters, digits, or _')
  .meta({ example: 'BACKUP_DIR' });

export const automationOsUserSchema = z
  .string()
  .regex(/^[a-z_][a-z0-9_-]{0,31}$/, 'Invalid Linux user name')
  .meta({ example: 'servix' });

export const automationWorkingDirSchema = z
  .string()
  .trim()
  .min(1)
  .max(512)
  .regex(/^\/[^\0]*$/, 'Working directory must be an absolute Linux path')
  .refine((p) => !p.split('/').includes('..'), 'Working directory cannot contain parent directory traversals')
  .meta({ example: '/var/lib/servix' });

export const automationTimezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_+\-/]+$/, 'Invalid timezone identifier')
  .meta({ example: 'Asia/Tokyo' });

export const automationTriggerSchema = z
  .object({
    type: automationTriggerType.default('manual'),
    expression: z.string().trim().max(120).nullable().default(null),
    runAt: z.string().datetime({ offset: true }).nullable().default(null),
    timezone: automationTimezoneSchema.nullable().default(null),
    enabled: z.boolean().default(false),
    catchUpPolicy: automationCatchUpPolicy.default('skip'),
    maxCatchUp: z.number().int().min(1).max(20).default(1),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'cron') {
      if (!v.expression) {
        ctx.addIssue({ code: 'custom', path: ['expression'], message: 'Enter a cron schedule expression' });
        return;
      }
      try {
        parseCron(v.expression);
      } catch (e) {
        ctx.addIssue({
          code: 'custom',
          path: ['expression'],
          message: e instanceof Error ? e.message : 'Invalid cron expression',
        });
      }
    }
    if (v.type === 'one_time' && !v.runAt) {
      ctx.addIssue({ code: 'custom', path: ['runAt'], message: 'Choose a date and time for the one-time schedule' });
    }
  });

export const automationVariableSchema = z.object({
  key: automationEnvKeySchema,
  value: z
    .string()
    .max(4096)
    .regex(/^[^\0]*$/, 'Invalid character')
    .meta({ example: '/var/backups' }),
});

export const automationSecretBindingSchema = z.object({
  envName: automationEnvKeySchema,
  secretId: z.string().min(4).max(64),
  secretName: z.string().trim().min(1).max(80).optional().default(''),
});

export const automationPolicySchema = z.object({
  runAs: automationOsUserSchema.default('servix'),
  workingDirectory: automationWorkingDirSchema.default('/tmp'),
  args: z
    .array(
      z
        .string()
        .max(512)
        .regex(/^[^\0]*$/, 'Invalid character')
        .meta({ example: '--verbose' }),
    )
    .max(32)
    .default([]),
  variables: z.array(automationVariableSchema).max(64).default([]),
  secretBindings: z.array(automationSecretBindingSchema).max(32).default([]),
  timeoutSec: z.number().int().min(5).max(86400).default(600),
  overlapPolicy: automationOverlapPolicy.default('skip'),
  maxParallel: z.number().int().min(1).max(16).default(1),
  retryCount: z.number().int().min(0).max(5).default(0),
  retryDelaySec: z.number().int().min(5).max(3600).default(30),
  logRetentionCount: z.number().int().min(5).max(500).default(50),
  logRetentionDays: z.number().int().min(1).max(365).default(30),
  maxLogBytes: z.number().int().min(16 * 1024).max(20 * 1024 * 1024).default(1024 * 1024),
});

export const automationSourceSchema = z
  .string()
  .min(1, 'Script source cannot be empty')
  .max(256 * 1024, 'Script exceeds 256 KB limit')
  .regex(/^[^\0]*$/, 'Script contains invalid NUL characters')
  .meta({ example: '#!/usr/bin/env bash\nset -euo pipefail\necho "ok"\n' });

export const automationTagSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[a-zA-Z0-9._-]+$/, 'Tags may only contain letters, numbers, dots, underscores, and hyphens')
  .meta({ example: 'daily' });

export const automationDraftInputSchema = z.object({
  name: z.string().trim().min(1, 'Give the automation a name').max(80),
  description: z.string().trim().max(400).default(''),
  category: automationCategory.default('custom'),
  tags: z.array(automationTagSchema).max(12).default([]),
  language: automationLanguage.default('bash'),
  source: automationSourceSchema,
  trigger: automationTriggerSchema.default({
    type: 'manual',
    expression: null,
    runAt: null,
    timezone: null,
    enabled: false,
    catchUpPolicy: 'skip',
    maxCatchUp: 1,
  }),
  policy: automationPolicySchema.default({
    runAs: 'servix',
    workingDirectory: '/tmp',
    args: [],
    variables: [],
    secretBindings: [],
    timeoutSec: 600,
    overlapPolicy: 'skip',
    maxParallel: 1,
    retryCount: 0,
    retryDelaySec: 30,
    logRetentionCount: 50,
    logRetentionDays: 30,
    maxLogBytes: 1024 * 1024,
  }),
  note: z.string().trim().max(240).optional(),
});
export type AutomationDraftInput = z.input<typeof automationDraftInputSchema>;

export const createAutomationSchema = automationDraftInputSchema.extend({
  id: automationIdSchema.optional(),
});

export const updateAutomationDraftSchema = automationDraftInputSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  'At least one field must be provided',
);

export const publishAutomationSchema = z.object({
  note: z.string().trim().max(240).default(''),
  enableSchedule: z.boolean().optional(),
});

export const enableAutomationSchema = z.object({
  enabled: z.boolean(),
});

export const runAutomationSchema = z.object({
  idempotencyKey: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{8,64}$/, 'Invalid idempotency key')
    .meta({ example: 'run_20261119_a1b2c3d4' })
    .optional(),
  versionId: automationVersionIdSchema.optional(),
});

export const restoreVersionSchema = z.object({
  versionId: automationVersionIdSchema,
});

export const automationIdParamSchema = z.object({ id: automationIdSchema });
export const automationRunIdParamSchema = z.object({ runId: automationRunIdSchema });
export const automationSecretIdParamSchema = z.object({
  secretId: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{4,64}$/, 'Invalid secret identifier')
    .meta({ example: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' }),
});

export const listAutomationsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: automationCategory.optional(),
  language: automationLanguage.optional(),
  state: z.enum(['draft', 'active', 'paused', 'running', 'failed', 'all']).optional(),
  sort: z.enum(['name', 'updated', 'last_run', 'next_run']).optional().default('name'),
});

export const listRunsQuerySchema = z.object({
  automationId: automationIdSchema.optional(),
  status: automationRunStatus.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(25),
  cursor: z.string().max(128).optional(),
});

export const runLogQuerySchema = z.object({
  automationId: automationIdSchema.optional(),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1024).max(262144).default(65536),
});

export const preflightAutomationSchema = z.object({
  language: automationLanguage.optional(),
  source: automationSourceSchema.optional(),
  trigger: automationTriggerSchema.optional(),
  policy: automationPolicySchema.optional(),
});

export const importAutomationsSchema = z.object({
  format: z.enum(['auto', 'json', 'cron', 'script']).default('auto'),
  filename: z.string().trim().max(160).optional(),
  text: z.string().min(1).max(512 * 1024),
  language: automationLanguage.optional(),
});

export const exportAutomationsQuerySchema = z.object({
  ids: z.string().max(2048).optional(),
});

export const createAutomationSecretSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[A-Za-z0-9._-]+$/, 'Secret names may only contain letters, numbers, dots, underscores, and hyphens')
    .meta({ example: 'RESTIC_PASSWORD' }),
  description: z.string().trim().max(240).default(''),
  value: z.string().min(1, 'Secret value cannot be empty').max(32768),
  scope: z.enum(['global', 'automation']).default('global'),
  automationId: automationIdSchema.nullable().optional().default(null),
});

export const updateAutomationSecretSchema = z.object({
  description: z.string().trim().max(240).optional(),
  value: z.string().min(1).max(32768).optional(),
});

const hhmmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use HH:MM 24-hour format')
  .meta({ example: '22:00' });

export const automationNotificationRuleSchema = z.object({
  enabled: z.boolean().default(true),
  onFailure: z.boolean().default(true),
  onTimeout: z.boolean().default(true),
  onSuccess: z.boolean().default(false),
  onRecovery: z.boolean().default(true),
  consecutiveFailures: z.number().int().min(1).max(20).default(1),
  cooldownMin: z.number().int().min(0).max(1440).default(15),
  quietHoursStart: hhmmSchema.nullable().default(null),
  quietHoursEnd: hhmmSchema.nullable().default(null),
  channels: z.array(automationNotificationChannel).min(1).max(4).default(['in_app']),
});
