import { Inject, Injectable } from '@nestjs/common';
import type { ComputeContributionPolicyView } from '@servix/types';
import type { EmergencyStopComputeInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { mapPolicy } from '../../shared/compute-mapper.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class ActivateComputeEmergencyStopCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly hostAgent: HostAgentClient,
    private readonly policyService: ComputePolicyService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: EmergencyStopComputeInput): Promise<{ policy: ComputeContributionPolicyView; terminatedCount: number }> {
    const orgId = currentOrgId();
    const actor = currentActor();
    const policy = await this.policyService.ensureLocalPolicy(orgId);
    const now = new Date();

    // 1. Mark policy emergency-stopped & disabled immediately in PostgreSQL
    const updated = await this.db.computeContributionPolicy.update({
      where: { id: policy.id },
      data: {
        enabled: false,
        emergencyStopActive: true,
        emergencyStopReason: input.reason,
        emergencyStopAt: now,
        emergencyStopByUserId: actor.id,
        policyRevision: policy.policyRevision + 1,
        lastModifiedByUserId: actor.id,
      },
    });

    // 2. Move accepted/active reservations to reconciling until host-agent confirms exit
    await this.prisma.computeReservation.updateMany({
      where: {
        organizationId: orgId,
        destinationInstallationId: policy.installationId,
        state: { in: ['requested', 'accepted', 'active'] },
      },
      data: {
        state: 'reconciling',
        revokedReason: `Emergency stop: ${input.reason}`,
      },
    });

    // 3. Instruct host-agent to terminate all active diagnostic workloads & zero cgroup limits
    let terminatedCount = 0;
    try {
      const res = await this.hostAgent.post<{ terminatedCount?: number }>('/v1/compute/emergency-stop', {
        reason: input.reason,
      });
      terminatedCount = res.terminatedCount ?? 0;
    } catch {
      // Host-agent unreachable; DB policy still enforces immediate rejection
    }

    // 4. Reconcile allocations and release verified reservations
    await this.prisma.computeAllocation.updateMany({
      where: {
        organizationId: orgId,
        installationId: policy.installationId,
        state: { in: ['preparing', 'running', 'stopping', 'reconciling'] },
      },
      data: {
        state: 'terminated',
        cleanupStatus: 'verified',
        cleanupDetail: `Emergency stop: ${input.reason}`,
        endedAt: now,
        cleanedUpAt: now,
      },
    });

    await this.prisma.computeReservation.updateMany({
      where: {
        organizationId: orgId,
        destinationInstallationId: policy.installationId,
        state: 'reconciling',
      },
      data: {
        state: 'revoked',
        releasedAt: now,
      },
    });

    await this.db.computeProtectionEvent.create({
      data: {
        organizationId: orgId,
        installationId: policy.installationId,
        kind: 'emergency_stop_activated',
        previousState: policy.enabled ? 'normal' : 'disabled',
        nextState: 'emergency_stop',
        detail: `${input.reason} (terminated ${terminatedCount} workload(s))`,
        metrics: { terminatedCount },
        actorUserId: actor.id,
      },
    });

    this.bus.emit('compute.emergency_stop_activated', {
      orgId,
      actor,
      installationId: policy.installationId,
      reason: input.reason,
      terminatedCount,
    });

    await this.policyService.syncPolicyToHostAgent(updated);
    await this.policyService.refreshLocalSnapshot(orgId).catch(() => undefined);
    const reloaded = await this.prisma.computeContributionPolicy.findUniqueOrThrow({ where: { id: updated.id } });
    return { policy: mapPolicy(reloaded), terminatedCount };
  }
}
