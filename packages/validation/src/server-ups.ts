// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

const id = z.string().trim().min(1).max(512);
const host = z
  .string()
  .trim()
  .min(1)
  .max(253)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9.:-]*$/, 'Enter a hostname or IP address')
  .meta({ example: '127.0.0.1' });
const port = z.coerce.number().int().min(1).max(65535);
const singleLine = z
  .string()
  .max(256)
  .regex(/^[^\r\n\0]*$/, 'Must be a single line')
  .meta({ example: 'secret' });
export const upsQuickActionTypeSchema = z.enum(['command', 'graceful_shutdown', 'view_logs']);
export const upsQuickActionSchema = z
  .object({
    action: upsQuickActionTypeSchema,
    deviceId: id,
    command: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.-]+$/)
      .meta({ example: 'test.battery.start' })
      .optional(),
  })
  .refine((v) => v.action !== 'command' || !!v.command, {
    message: 'A UPS command is required',
    path: ['command'],
  });
export const upsSaveDeviceSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(64),
  upsName: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/)
    .meta({ example: 'ups' }),
  host,
  port: port.default(3493),
  location: z.string().trim().max(128).default(''),
  shutdownEnabled: z.boolean().default(false),
  shutdownBatteryThreshold: z.coerce.number().int().min(5).max(95).default(20),
  shutdownRuntimeThreshold: z.coerce.number().int().min(1).max(120).default(5),
  username: singleLine.default(''),
  // Omitted means retain the current password; an empty string clears it.
  password: singleLine.optional(),
});
export const upsGlobalSettingsSchema = z.object({
  host,
  port: port.default(3493),
  pollInterval: z.coerce.number().int().min(2).max(60).default(5),
  shutdownDelay: z.coerce.number().int().min(0).max(3600).default(30),
});
export const upsRemoveDeviceSchema = z.object({ id });
export const upsOverviewQuerySchema = z.object({
  deviceId: id.optional(),
  timeRange: z.enum(['1h', '6h', '24h', '7d']).default('24h'),
});
