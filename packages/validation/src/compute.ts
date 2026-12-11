import {
  COMPUTE_CONTRIBUTION_MODES,
  COMPUTE_DIAGNOSTIC_TEMPLATES,
  COMPUTE_EXECUTION_RUNTIMES,
  COMPUTE_PROTECTION_MODES,
  COMPUTE_WINDOW_CLOSE_POLICIES,
} from '@servix/types';
import { z } from 'zod';

const timeHhMm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).meta({ example: '22:00' });

export const computeScheduleWindowSchema = z.object({
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  startTime: timeHhMm,
  endTime: timeHhMm,
});

export const updateComputePolicySchema = z.object({
  enabled: z.boolean().optional(),
  mode: z.enum(COMPUTE_CONTRIBUTION_MODES).optional(),
  maxCpuMillicores: z.number().int().min(0).max(1_024_000).optional(),
  maxMemoryBytes: z.number().int().min(0).max(16 * 1024 ** 4).optional(),
  maxStorageBytes: z.number().int().min(0).max(1024 * 1024 ** 4).optional(),
  maxDiskReadBps: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).nullable().optional(),
  maxDiskWriteBps: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).nullable().optional(),
  maxPids: z.number().int().min(4).max(100_000).optional(),
  minCpuHeadroomPct: z.number().int().min(5).max(95).optional(),
  minAvailableMemoryBytes: z.number().int().min(64 * 1024 * 1024).max(16 * 1024 ** 4).optional(),
  minFreeStorageBytes: z.number().int().min(256 * 1024 * 1024).max(1024 * 1024 ** 4).optional(),
  maxConcurrentWorkloads: z.number().int().min(1).max(64).optional(),
  allowedWorkloadCategories: z.array(z.string().trim().min(1).max(64)).max(32).optional(),
  allowedRuntimes: z.array(z.enum(COMPUTE_EXECUTION_RUNTIMES)).min(1).max(4).optional(),
  approvedStoragePaths: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(256)
        .refine((p) => p.startsWith('/') && !p.includes('..') && p !== '/', {
          message: 'Storage path must be an absolute non-root path without traversal',
        }),
    )
    .max(16)
    .optional(),
  approvedGpuIds: z.array(z.string().trim().min(1).max(128)).max(16).optional(),
  scheduleTimezone: z.string().trim().min(1).max(64).optional(),
  scheduleWindows: z.array(computeScheduleWindowSchema).max(21).optional(),
  windowClosePolicy: z.enum(COMPUTE_WINDOW_CLOSE_POLICIES).optional(),
  protectionMode: z.enum(COMPUTE_PROTECTION_MODES).optional(),
  cpuPressureThresholdPct: z.number().min(1).max(100).optional(),
  memoryPressureThresholdPct: z.number().min(1).max(100).optional(),
  ioPressureThresholdPct: z.number().min(1).max(100).optional(),
  recoveryStabilizationSec: z.number().int().min(5).max(3600).optional(),
  criticalServices: z
    .array(z.string().trim().regex(/^[A-Za-z0-9_.@-]{1,128}$/).meta({ example: 'postgresql.service' }))
    .max(32)
    .optional(),
});
export type UpdateComputePolicyInput = z.infer<typeof updateComputePolicySchema>;

export const upsertComputePeerGrantSchema = z.object({
  enabled: z.boolean(),
  maxCpuMillicores: z.number().int().min(100).max(1_024_000).nullable().optional(),
  maxMemoryBytes: z.number().int().min(16 * 1024 * 1024).max(16 * 1024 ** 4).nullable().optional(),
  maxStorageBytes: z.number().int().min(16 * 1024 * 1024).max(1024 * 1024 ** 4).nullable().optional(),
  allowedWorkloadCategories: z.array(z.string().trim().min(1).max(64)).max(32).default(['diagnostic']),
  allowedRuntimes: z.array(z.enum(COMPUTE_EXECUTION_RUNTIMES)).min(1).max(4).default(['restricted_host']),
});
export type UpsertComputePeerGrantInput = z.infer<typeof upsertComputePeerGrantSchema>;

export const createComputeReservationSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(128).meta({ example: 'resv-0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' }),
  workloadCategory: z.string().trim().min(1).max(64).default('diagnostic'),
  runtime: z.enum(COMPUTE_EXECUTION_RUNTIMES).default('restricted_host'),
  cpuMillicores: z.number().int().min(50).max(1_024_000),
  memoryBytes: z.number().int().min(16 * 1024 * 1024).max(16 * 1024 ** 4),
  storageBytes: z.number().int().min(0).max(1024 * 1024 ** 4).default(64 * 1024 * 1024),
  diskReadBps: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).nullable().optional(),
  diskWriteBps: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).nullable().optional(),
  pidsLimit: z.number().int().min(2).max(4096).default(32),
  leaseSeconds: z.number().int().min(10).max(600).default(120),
});
export type CreateComputeReservationInput = z.infer<typeof createComputeReservationSchema>;

export const renewComputeReservationSchema = z.object({
  leaseSeconds: z.number().int().min(10).max(600).default(120),
});
export type RenewComputeReservationInput = z.infer<typeof renewComputeReservationSchema>;

export const emergencyStopComputeSchema = z.object({
  reason: z.string().trim().min(3).max(500).default('Administrator triggered emergency stop'),
});
export type EmergencyStopComputeInput = z.infer<typeof emergencyStopComputeSchema>;

export const runComputeDiagnosticSchema = z.object({
  template: z.enum(COMPUTE_DIAGNOSTIC_TEMPLATES),
  destinationPeerId: z.string().uuid().optional(),
  runtime: z.enum(['restricted_host', 'docker']).default('restricted_host'),
  cpuMillicores: z.number().int().min(100).max(8000).default(500),
  memoryBytes: z.number().int().min(32 * 1024 * 1024).max(2 * 1024 ** 3).default(128 * 1024 * 1024),
  storageBytes: z.number().int().min(16 * 1024 * 1024).max(2 * 1024 ** 3).default(64 * 1024 * 1024),
  diskReadBps: z.number().int().min(1024 * 1024).max(500 * 1024 * 1024).nullable().optional(),
  diskWriteBps: z.number().int().min(1024 * 1024).max(500 * 1024 * 1024).nullable().optional(),
  pidsLimit: z.number().int().min(4).max(256).default(16),
  durationSec: z.number().int().min(2).max(60).default(8),
  confirmProductionExecution: z.boolean().default(false),
});
export type RunComputeDiagnosticInput = z.infer<typeof runComputeDiagnosticSchema>;
