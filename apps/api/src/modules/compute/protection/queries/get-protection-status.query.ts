// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeProtectionStatusView } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { mapProtectionEvent } from '../../shared/compute-mapper.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class GetComputeProtectionStatusQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly policyService: ComputePolicyService,
  ) {}

  async run(): Promise<ComputeProtectionStatusView> {
    const orgId = currentOrgId();
    const policy = await this.policyService.ensureLocalPolicy(orgId);
    const [hostProt, recentEvents] = await Promise.all([
      this.policyService.getLocalHostProtection(),
      this.db.computeProtectionEvent.findMany({
        where: { installationId: policy.installationId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    const snap = hostProt.snapshot;
    return {
      installationId: policy.installationId,
      state: policy.emergencyStopActive
        ? 'emergency_stop'
        : !policy.enabled
          ? 'disabled'
          : snap?.state ?? 'normal',
      evaluatedAt: snap?.evaluatedAt ?? new Date().toISOString(),
      hostAgentReachable: hostProt.reachable,
      autonomousMode: snap?.autonomousMode ?? false,
      productionCpuPct: snap?.productionCpuPct ?? null,
      sharedCpuMillicores: snap?.sharedCpuMillicores ?? 0,
      currentSharedCpuBudgetMillicores: snap?.currentSharedCpuBudgetMillicores ?? 0,
      productionMemoryAvailableBytes: snap?.productionMemoryAvailableBytes ?? null,
      sharedMemoryCurrentBytes: snap?.sharedMemoryCurrentBytes ?? 0,
      currentSharedMemoryBudgetBytes: snap?.currentSharedMemoryBudgetBytes ?? 0,
      cpuPressureAvg10: snap?.cpuPressureAvg10 ?? null,
      memoryPressureAvg10: snap?.memoryPressureAvg10 ?? null,
      ioPressureAvg10: snap?.ioPressureAvg10 ?? null,
      criticalServicesHealthy: snap?.criticalServicesHealthy ?? true,
      unhealthyServices: snap?.unhealthyServices ?? [],
      activeDiagnosticCount: snap?.activeDiagnosticCount ?? 0,
      throttleActive: snap?.throttleActive ?? false,
      emergencyStopActive: policy.emergencyStopActive || Boolean(snap?.emergencyStopActive),
      recoveringUntil: snap?.recoveringUntil ?? null,
      oomEventsObserved: snap?.oomEventsObserved ?? 0,
      recentEvents: recentEvents.map(mapProtectionEvent),
    };
  }
}
