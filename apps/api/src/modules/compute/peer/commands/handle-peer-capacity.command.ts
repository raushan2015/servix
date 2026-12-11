import { Injectable } from '@nestjs/common';
import type { ComputeCapacityAdvertisement } from '@servix/types';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { problem } from '../../../../core/errors/problem.js';
import type { AuthenticatedPeerContext } from '../../../connect/shared/peer-auth.guard.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class HandlePeerComputeCapacityCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ComputePolicyService,
  ) {}

  async execute(ctx: AuthenticatedPeerContext): Promise<ComputeCapacityAdvertisement> {
    const canCap = ctx.peer.inboundPermissions.includes('compute:capacity:read');
    const canInv = ctx.peer.inboundPermissions.includes('compute:inventory:read');
    if (!canCap && !canInv) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer is not authorized for compute:capacity:read or compute:inventory:read');
    }

    const adv = await this.policyService.refreshLocalSnapshot(ctx.identity.organizationId);
    const grant = await this.prisma.computePeerGrant.findUnique({ where: { peerId: ctx.peer.id } });

    if (!grant || !grant.enabled) {
      const reasonCodes = [...new Set([...adv.reasonCodes, 'PEER_NOT_AUTHORIZED' as const])];
      return {
        ...adv,
        capacity: {
          ...adv.capacity,
          eligibleCpuMillicores: 0,
          enforceableCpuMillicores: 0,
          eligibleMemoryBytes: 0,
          enforceableMemoryBytes: 0,
          eligibleStorageBytes: 0,
          eligible: false,
          reasonCodes,
        },
        reasonCodes,
      };
    }

    // Apply per-peer contribution ceiling if configured
    const eligibleCpu =
      grant.maxCpuMillicores != null
        ? Math.min(adv.capacity.eligibleCpuMillicores, grant.maxCpuMillicores)
        : adv.capacity.eligibleCpuMillicores;
    const eligibleMem =
      grant.maxMemoryBytes != null
        ? Math.min(adv.capacity.eligibleMemoryBytes, Number(grant.maxMemoryBytes))
        : adv.capacity.eligibleMemoryBytes;
    const eligibleStorage =
      grant.maxStorageBytes != null
        ? Math.min(adv.capacity.eligibleStorageBytes, Number(grant.maxStorageBytes))
        : adv.capacity.eligibleStorageBytes;

    return {
      ...adv,
      capacity: {
        ...adv.capacity,
        eligibleCpuMillicores: eligibleCpu,
        enforceableCpuMillicores: Math.min(adv.capacity.enforceableCpuMillicores, eligibleCpu),
        eligibleMemoryBytes: eligibleMem,
        enforceableMemoryBytes: Math.min(adv.capacity.enforceableMemoryBytes, eligibleMem),
        eligibleStorageBytes: eligibleStorage,
        eligible: adv.capacity.eligible && eligibleCpu > 0 && eligibleMem > 0,
      },
    };
  }
}
