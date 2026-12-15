// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeContributionPolicyView } from '@servix/types';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { DomainEventBus } from '../../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { mapPolicy } from '../../shared/compute-mapper.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class ClearComputeEmergencyStopCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly hostAgent: HostAgentClient,
    private readonly policyService: ComputePolicyService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(): Promise<ComputeContributionPolicyView> {
    const orgId = currentOrgId();
    const actor = currentActor();
    const policy = await this.policyService.ensureLocalPolicy(orgId);

    const updated = await this.db.computeContributionPolicy.update({
      where: { id: policy.id },
      data: {
        emergencyStopActive: false,
        emergencyStopReason: null,
        policyRevision: policy.policyRevision + 1,
        lastModifiedByUserId: actor.id,
      },
    });

    await this.hostAgent.post('/v1/compute/emergency-stop/clear', {}).catch(() => undefined);

    await this.db.computeProtectionEvent.create({
      data: {
        organizationId: orgId,
        installationId: policy.installationId,
        kind: 'emergency_stop_cleared',
        previousState: 'emergency_stop',
        nextState: updated.enabled ? 'recovering' : 'disabled',
        detail: 'Emergency stop cleared by authorized administrator',
        actorUserId: actor.id,
      },
    });

    this.bus.emit('compute.emergency_stop_cleared', {
      orgId,
      actor,
      installationId: policy.installationId,
    });

    await this.policyService.syncPolicyToHostAgent(updated);
    await this.policyService.refreshLocalSnapshot(orgId).catch(() => undefined);
    const reloaded = await this.prisma.computeContributionPolicy.findUniqueOrThrow({ where: { id: updated.id } });
    return mapPolicy(reloaded);
  }
}
