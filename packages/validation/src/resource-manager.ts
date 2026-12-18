// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

// Exact system.slice children only. A workload cannot nominate the panel or an arbitrary service.
export const backgroundUnit = z.string().max(200)
  .regex(/^(?:(?:actions\.runner\.|servix-batch-)[A-Za-z0-9_.-]+|gitlab-runner)\.service$/)
  .meta({ example: 'servix-batch-tests.service' });

export const resourcePolicySchema = z.strictObject({
  revision: z.number().int().min(0).max(2147483646),
  enabled: z.boolean(),
  cpuThresholdPct: z.number().int().min(50).max(98),
  reserveMiB: z.number().int().min(256).max(1048576),
  backgroundCpuPct: z.number().int().min(10).max(400),
  backgroundMemoryMiB: z.number().int().min(256).max(1048576),
  idleMinutes: z.number().int().min(5).max(1440),
  deferTagged: z.boolean(),
  units: z.array(backgroundUnit).max(32),
  apps: z.array(z.string().regex(/^[a-f0-9]{64}$/).meta({ example: 'a'.repeat(64) })).max(16),
});
