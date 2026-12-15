// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeSchedulerConfig } from '@servix/database';

type ConsumptionPolicy = Pick<ComputeSchedulerConfig,
  'resourceSharingEnabled' | 'consumptionEnabled' | 'mode' | 'automaticSchedulingEnabled' | 'allowedProviders'>;

// Explicit placements can bypass automatic scheduling, never the owner's sharing controls.
export function canConsumeRemote(cfg: ConsumptionPolicy, installationId?: string, automatic = true): boolean {
  return cfg.resourceSharingEnabled && cfg.consumptionEnabled && cfg.mode !== 'disabled' &&
    (!automatic || (cfg.automaticSchedulingEnabled && cfg.mode !== 'manual')) &&
    (installationId === undefined || cfg.allowedProviders.length === 0 || cfg.allowedProviders.includes(installationId));
}
