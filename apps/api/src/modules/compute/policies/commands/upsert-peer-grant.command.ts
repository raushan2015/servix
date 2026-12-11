import { Inject, Injectable } from '@nestjs/common';
import type { ComputePeerGrantView } from '@servix/types';
import type { UpsertComputePeerGrantInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { conflict, notFound } from '../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../core/events/domain-event-bus.js';
import { mapPeerGrant } from '../../shared/compute-mapper.js';

@Injectable()
export class UpsertComputePeerGrantCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(peerId: string, input: UpsertComputePeerGrantInput): Promise<ComputePeerGrantView> {
    const orgId = currentOrgId();
    const actor = currentActor();

    const peer = await this.db.connectPeer.findUnique({ where: { id: peerId } });
    if (!peer) throw notFound('Peer server not found');
    if (peer.trustStatus !== 'trusted' && input.enabled) {
      throw conflict('PEER_REVOKED', 'Cannot authorize Compute contribution for a revoked peer');
    }

    const row = await this.db.computePeerGrant.upsert({
      where: { peerId },
      update: {
        enabled: input.enabled,
        maxCpuMillicores: input.maxCpuMillicores ?? null,
        maxMemoryBytes: input.maxMemoryBytes == null ? null : BigInt(input.maxMemoryBytes),
        maxStorageBytes: input.maxStorageBytes == null ? null : BigInt(input.maxStorageBytes),
        allowedWorkloadCategories: input.allowedWorkloadCategories,
        allowedRuntimes: input.allowedRuntimes,
        grantedByUserId: input.enabled ? actor.id : undefined,
        revokedAt: input.enabled ? null : new Date(),
      },
      create: {
        organizationId: orgId,
        peerId,
        enabled: input.enabled,
        maxCpuMillicores: input.maxCpuMillicores ?? null,
        maxMemoryBytes: input.maxMemoryBytes == null ? null : BigInt(input.maxMemoryBytes),
        maxStorageBytes: input.maxStorageBytes == null ? null : BigInt(input.maxStorageBytes),
        allowedWorkloadCategories: input.allowedWorkloadCategories,
        allowedRuntimes: input.allowedRuntimes,
        grantedByUserId: actor.id,
        revokedAt: input.enabled ? null : new Date(),
      },
      include: { peer: { select: { peerInstallationId: true, displayName: true } } },
    });

    this.bus.emit('compute.peer_grant_updated', {
      orgId,
      actor,
      peerId: peer.id,
      peerInstallationId: peer.peerInstallationId,
      peerName: peer.displayName,
      enabled: row.enabled,
    });

    return mapPeerGrant(row);
  }
}
