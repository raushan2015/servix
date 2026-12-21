// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

// Only portable Docker settings cross installations. Never accept a raw Docker create request.
const port = z.string().regex(/^\d{1,5}$/).refine(v => Number(v) > 0 && Number(v) <= 65535);
const args = z.array(z.string().max(131072)).max(4096);
const bindings = z.record(z.string().regex(/^\d{1,5}\/(tcp|udp)$/), z.array(z.object({
  HostIp: z.enum(['', '0.0.0.0', '127.0.0.1', '::', '::1']), HostPort: port,
})).max(16));

export const containerInfoSchema = z.object({
  name: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/),
  image: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  arch: z.string().max(32),
  imageBytes: z.number().int().positive().max(32 * 1024 ** 3),
  cpuMillicores: z.number().int().min(50).max(1024000),
  memoryBytes: z.number().int().min(16 * 1024 ** 2).max(16 * 1024 ** 4),
  pidsLimit: z.number().int().min(2).max(4096),
  ports: bindings,
  startedAt: z.string().min(1).max(64),
});
export type ContainerInfo = z.infer<typeof containerInfoSchema>;

export const containerSettingsSchema = z.object({
  Env: args, Cmd: args.nullable(), Entrypoint: args.nullable(), User: z.string().max(256), WorkingDir: z.string().max(4096),
  Healthcheck: z.object({ Test: args, Interval: z.number().int().nonnegative().optional(), Retries: z.number().int().nonnegative().optional(),
    Timeout: z.number().int().nonnegative().optional(), StartPeriod: z.number().int().nonnegative().optional(),
    StartInterval: z.number().int().nonnegative().optional() }).optional(),
  ReadonlyRootfs: z.boolean(),
  CapDrop: z.array(z.string().regex(/^[A-Z0-9_]+$/)).max(128),
  RestartPolicy: z.object({ Name: z.enum(['', 'no', 'always', 'unless-stopped', 'on-failure']), MaximumRetryCount: z.number().int().nonnegative() }),
});
export type ContainerSettingsForMove = z.infer<typeof containerSettingsSchema>;

export const containerTransferSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('check'), info: containerInfoSchema }),
  z.object({ action: z.literal('begin'), info: containerInfoSchema }),
  z.object({ action: z.literal('chunk'), offset: z.number().int().nonnegative(), data: z.string().min(4).max(1400000).base64() }),
  z.object({ action: z.literal('launch'), digest: z.string().regex(/^[0-9a-f]{64}$/), settings: containerSettingsSchema }),
  z.object({ action: z.literal('commit') }),
  z.object({ action: z.literal('abort') }),
]);
export type ContainerTransfer = z.infer<typeof containerTransferSchema>;
