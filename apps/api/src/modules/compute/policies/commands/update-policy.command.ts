// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeContributionPolicyView } from '@servix/types';
import type { UpdateComputePolicyInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { badRequest, conflict } from '../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../core/events/domain-event-bus.js';
import { mapPolicy } from '../../shared/compute-mapper.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class UpdateComputePolicyCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly policyService: ComputePolicyService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: UpdateComputePolicyInput): Promise<ComputeContributionPolicyView> {
    const orgId = currentOrgId();
    const actor = currentActor();
    const current = await this.policyService.ensureLocalPolicy(orgId);

    if (input.gpuEnabled === true) {
      throw badRequest(
        'GPU_EXECUTION_UNSUPPORTED',
        'Hardware-enforced GPU compute contribution and VRAM isolation are unvalidated in this release; GPU sharing remains disabled',
      );
    }
    if (current.emergencyStopActive && input.enabled === true) {
      throw conflict(
        'EMERGENCY_STOP_ACTIVE',
        'Cannot enable resource contribution while an emergency stop is active. Clear the emergency stop first.',
      );
    }

    const nextEnabled = input.enabled ?? current.enabled;
    const nextMode = input.mode ?? (nextEnabled && current.mode === 'disabled' ? 'dynamic' : current.mode);
    if (nextEnabled && nextMode === 'disabled') {
      throw badRequest('INVALID_CONTRIBUTION_MODE', 'Choose fixed, dynamic, or scheduled mode when enabling contribution');
    }

    const changes = Object.keys(input).filter((k) => (input as Record<string, unknown>)[k] !== undefined);
    const nextRevision = current.policyRevision + 1;

    const updated = await this.db.computeContributionPolicy.update({
      where: { id: current.id },
      data: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.mode !== undefined || (nextEnabled && current.mode === 'disabled') ? { mode: nextMode } : {}),
        ...(input.maxCpuMillicores !== undefined ? { maxCpuMillicores: input.maxCpuMillicores } : {}),
        ...(input.maxMemoryBytes !== undefined ? { maxMemoryBytes: BigInt(input.maxMemoryBytes) } : {}),
        ...(input.maxStorageBytes !== undefined ? { maxStorageBytes: BigInt(input.maxStorageBytes) } : {}),
        ...(input.maxDiskReadBps !== undefined ? { maxDiskReadBps: input.maxDiskReadBps == null ? null : BigInt(input.maxDiskReadBps) } : {}),
        ...(input.maxDiskWriteBps !== undefined ? { maxDiskWriteBps: input.maxDiskWriteBps == null ? null : BigInt(input.maxDiskWriteBps) } : {}),
        ...(input.maxPids !== undefined ? { maxPids: input.maxPids } : {}),
        ...(input.minCpuHeadroomPct !== undefined ? { minCpuHeadroomPct: input.minCpuHeadroomPct } : {}),
        ...(input.minAvailableMemoryBytes !== undefined ? { minAvailableMemoryBytes: BigInt(input.minAvailableMemoryBytes) } : {}),
        ...(input.minFreeStorageBytes !== undefined ? { minFreeStorageBytes: BigInt(input.minFreeStorageBytes) } : {}),
        ...(input.maxConcurrentWorkloads !== undefined ? { maxConcurrentWorkloads: input.maxConcurrentWorkloads } : {}),
        ...(input.allowedWorkloadCategories !== undefined ? { allowedWorkloadCategories: input.allowedWorkloadCategories } : {}),
        ...(input.allowedRuntimes !== undefined ? { allowedRuntimes: input.allowedRuntimes } : {}),
        ...(input.approvedStoragePaths !== undefined ? { approvedStoragePaths: input.approvedStoragePaths } : {}),
        ...(input.approvedGpuIds !== undefined ? { approvedGpuIds: input.approvedGpuIds } : {}),
        ...(input.gpuEnabled !== undefined ? { gpuEnabled: input.gpuEnabled } : {}),
        ...(input.maxGpuMemoryBytes !== undefined ? { maxGpuMemoryBytes: BigInt(input.maxGpuMemoryBytes) } : {}),
        ...(input.scheduleTimezone !== undefined ? { scheduleTimezone: input.scheduleTimezone } : {}),
        ...(input.scheduleWindows !== undefined ? { scheduleWindows: JSON.parse(JSON.stringify(input.scheduleWindows)) } : {}),
        ...(input.windowClosePolicy !== undefined ? { windowClosePolicy: input.windowClosePolicy } : {}),
        ...(input.protectionMode !== undefined ? { protectionMode: input.protectionMode } : {}),
        ...(input.cpuPressureThresholdPct !== undefined ? { cpuPressureThresholdPct: input.cpuPressureThresholdPct } : {}),
        ...(input.memoryPressureThresholdPct !== undefined ? { memoryPressureThresholdPct: input.memoryPressureThresholdPct } : {}),
        ...(input.ioPressureThresholdPct !== undefined ? { ioPressureThresholdPct: input.ioPressureThresholdPct } : {}),
        ...(input.recoveryStabilizationSec !== undefined ? { recoveryStabilizationSec: input.recoveryStabilizationSec } : {}),
        ...(input.criticalServices !== undefined ? { criticalServices: input.criticalServices } : {}),
        ...(input.allowImagePull !== undefined ? { allowImagePull: input.allowImagePull } : {}),
        ...(input.approvedRegistries !== undefined ? { approvedRegistries: input.approvedRegistries } : {}),
        ...(input.approvedImagePatterns !== undefined ? { approvedImagePatterns: input.approvedImagePatterns } : {}),
        ...(input.maxImageCacheBytes !== undefined ? { maxImageCacheBytes: BigInt(input.maxImageCacheBytes) } : {}),
        ...(input.maxConcurrentImagePulls !== undefined ? { maxConcurrentImagePulls: input.maxConcurrentImagePulls } : {}),
        ...(input.maxArtifactCacheBytes !== undefined ? { maxArtifactCacheBytes: BigInt(input.maxArtifactCacheBytes) } : {}),
        ...(input.maxPeerTransferBps !== undefined ? { maxPeerTransferBps: input.maxPeerTransferBps == null ? null : BigInt(input.maxPeerTransferBps) } : {}),
        policyRevision: nextRevision,
        lastModifiedByUserId: actor.id,
      },
    });

    const applied = await this.policyService.syncPolicyToHostAgent(updated);
    await this.policyService.refreshLocalSnapshot(orgId).catch(() => undefined);
    const reloaded = await this.prisma.computeContributionPolicy.findUniqueOrThrow({ where: { id: updated.id } });

    await this.db.computeProtectionEvent.create({
      data: {
        organizationId: orgId,
        installationId: updated.installationId,
        kind: 'policy_updated',
        detail: `Contribution policy updated to revision ${nextRevision} (${updated.enabled ? updated.mode : 'disabled'})`,
        metrics: { policyRevision: nextRevision, verified: applied.verified },
        actorUserId: actor.id,
      },
    });

    this.bus.emit('compute.policy_updated', {
      orgId,
      actor,
      installationId: updated.installationId,
      enabled: updated.enabled,
      mode: updated.mode,
      policyRevision: nextRevision,
      changes,
    });

    if (applied.verified) {
      this.bus.emit('compute.enforcement_applied', {
        orgId,
        actor,
        installationId: updated.installationId,
        policyRevision: nextRevision,
        verified: true,
      });
    } else if (updated.enabled) {
      this.bus.emit('compute.enforcement_failed', {
        orgId,
        actor,
        installationId: updated.installationId,
        error: applied.error ?? 'Host enforcement could not be verified',
      });
    }

    await this.policyService.refreshLocalSnapshot(orgId).catch(() => undefined);
    return mapPolicy(reloaded);
  }
}
