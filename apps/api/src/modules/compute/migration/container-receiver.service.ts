// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ContainerTransfer } from '@servix/validation';
import { RequestContextStore } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict, problem } from '../../../core/errors/problem.js';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import type { AuthenticatedPeerContext } from '../../connect/shared/peer-auth.guard.js';
import { HandlePeerComputeReservationCommand } from '../reservations/commands/handle-peer-reservation.command.js';
import { ReleaseComputeReservationCommand } from '../reservations/commands/release-reservation.command.js';
import { isCurrentGrant } from '../reservations/reservation-access.js';
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';

export const containerScopes = ['docker:manage', 'compute:migrations:manage', 'compute:workloads:execute'];
export const storageForMove = (size: number) => 3 * size + 16 * 1024 ** 2;

@Injectable()
export class ContainerReceiverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: ConnectIdentityService,
    private readonly scheduler: ComputeSchedulerService,
    private readonly reserve: HandlePeerComputeReservationCommand,
    private readonly release: ReleaseComputeReservationCommand,
    private readonly host: HostActions,
  ) {}

  async receive(ctx: AuthenticatedPeerContext, migrationId: string, frame: ContainerTransfer) {
    const orgId = ctx.identity.organizationId;
    if (!containerScopes.every(s => ctx.peer.inboundPermissions.includes(s)) || orgId !== await this.identity.hostOwnerOrgId()) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'This server has not granted Docker and migration access.');
    }
    const key = createHash('sha256').update(JSON.stringify([orgId, ctx.peer.id, migrationId])).digest('hex');
    const idempotencyKey = 'container-' + key;
    const { action } = frame;
    const path = '/v1/compute/migrations/receive-container';
    const payload = { key, frame };
    const where = { organizationId: orgId, requestingInstallationId: ctx.peer.peerInstallationId,
      destinationInstallationId: ctx.identity.installationId, idempotencyKey, workloadCategory: 'container', runtime: 'docker' };
    const reservation = await this.prisma.computeReservation.findFirst({ where });
    if (action !== 'abort') {
      const [cfg, policy, grant] = await Promise.all([
        this.scheduler.ensureConfig(orgId),
        this.prisma.computeContributionPolicy.findUnique({ where: { organizationId: orgId } }),
        this.prisma.computePeerGrant.findUnique({ where: { peerId: ctx.peer.id, organizationId: orgId } }),
      ]);
      if (!cfg.resourceSharingEnabled || !cfg.migrationEnabled || !policy?.enabled || policy.mode === 'disabled' ||
        policy.emergencyStopActive || !isCurrentGrant(grant) ||
        ![policy, grant].every(rule => rule.allowedRuntimes.includes('docker') && rule.allowedWorkloadCategories.includes('container'))) {
        throw conflict('CONTAINER_PERMISSION', 'Enable sharing, migrations and Docker app moves for this peer on the destination.');
      }
      if (action === 'check' || action === 'begin') {
        if (frame.info.pidsLimit > policy.maxPids || policy.criticalServices.includes(frame.info.name)) {
          throw conflict('CONTAINER_POLICY', 'The app exceeds the process limit or uses a protected name.');
        }
        if (action === 'check') return this.host.agent.post(path, payload);
        if (reservation) throw conflict('DUPLICATE_MOVE', 'This move has already been attempted.');
        const { cpuMillicores, memoryBytes, pidsLimit, imageBytes } = frame.info;
        const held = await this.reserve.execute(ctx, {
          idempotencyKey, workloadCategory: 'container', runtime: 'docker', cpuMillicores, memoryBytes, pidsLimit,
          storageBytes: storageForMove(imageBytes), gpuCount: 0, gpuMemoryBytes: 0, leaseSeconds: 600, expectedConfigRevision: cfg.configRevision,
        });
        if (held.state !== 'accepted') throw conflict('RESERVATION_FAILED', 'Destination capacity unavailable.');
      } else if (!reservation || reservation.state !== 'accepted' || reservation.expiresAt <= new Date() ||
          reservation.policyRevision !== policy.policyRevision || (grant.maxMemoryBytes != null && reservation.memoryBytes > grant.maxMemoryBytes) ||
          (grant.maxStorageBytes != null && reservation.storageBytes > grant.maxStorageBytes) ||
          (grant.maxCpuMillicores != null && reservation.cpuMillicores > grant.maxCpuMillicores)) {
        throw conflict('MOVE_EXPIRED', 'Destination permission or capacity changed. Check the move again.');
      }
    }
    // A move hands the app to the other Docker administrator permanently. Capacity is reserved
    // during staging and verification. After handoff Docker owns the app as a local container.
    return RequestContextStore.run({ requestId: migrationId, organizationId: orgId }, async () => {
      const result = await this.host.run('docker.move.' + action, migrationId,
        'Incoming Docker move from ' + ctx.peer.peerInstallationId, path, payload, 300000);
      if ((action === 'commit' || action === 'abort') && reservation?.state === 'accepted') {
        await this.release.executeInternal(reservation.id, orgId).catch(() => undefined);
      }
      return result;
    });
  }
}
