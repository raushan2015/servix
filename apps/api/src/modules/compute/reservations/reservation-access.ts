// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputePeerGrant, Prisma } from '@servix/database';
import { currentOrgId } from '../../../core/context/request-context.js';
import { conflict, notFound, problem } from '../../../core/errors/problem.js';

export interface PeerReservationCaller {
  orgId: string;
  requestingInstallationId: string;
  peerId: string;
  inboundPermissions?: string[];
  enforcePeerGrant: true;
}

export async function lockReservation(tx: Prisma.TransactionClient, id: string, orgId: string) {
  await tx.$executeRaw`SELECT id FROM compute_reservation WHERE id = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
  return tx.computeReservation.findUnique({ where: { id, organizationId: orgId }, include: { allocation: true } });
}

export function isCurrentGrant(grant: (ComputePeerGrant & { expiresAt?: Date | null }) | null): grant is ComputePeerGrant {
  return !!grant?.enabled && !grant.revokedAt && (grant.expiresAt == null || grant.expiresAt > new Date());
}

export async function authorizeReservation(
  tx: Prisma.TransactionClient, id: string, caller: PeerReservationCaller | undefined, renewal: boolean, internalOrgId?: string,
) {
  const orgId = caller?.orgId ?? internalOrgId ?? currentOrgId();
  await tx.$executeRaw`SELECT id FROM compute_contribution_policy WHERE "organizationId" = ${orgId} FOR UPDATE`;
  const row = await lockReservation(tx, id, orgId);
  if (!row) throw notFound('Reservation');
  const policy = await tx.computeContributionPolicy.findUniqueOrThrow({ where: { organizationId: orgId } });
  if (row.requestingInstallationId !== (caller?.requestingInstallationId ?? policy.installationId)) {
    throw problem(403, 'RESERVATION_OWNERSHIP_DENIED', 'Reservation belongs to another installation');
  }
  if (caller) {
    if (caller.inboundPermissions) {
      const requiredScope = row.workloadCategory === 'diagnostic' ? 'compute:diagnostics:run' : 'compute:workloads:execute';
      if (!caller.inboundPermissions.includes(requiredScope)) {
        throw problem(403, 'PEER_SCOPE_DENIED', `Peer is not authorized for ${requiredScope}`);
      }
    }
    await tx.$executeRaw`SELECT id FROM compute_peer_grant WHERE "peerId" = ${caller.peerId} AND "organizationId" = ${orgId} FOR SHARE`;
    const grant = await tx.computePeerGrant.findUnique({ where: { peerId: caller.peerId, organizationId: orgId } });
    if (!isCurrentGrant(grant) ||
        (renewal && (!grant.allowedRuntimes.includes(row.runtime) ||
          !grant.allowedWorkloadCategories.includes(row.workloadCategory) ||
          (grant.maxCpuMillicores != null && row.cpuMillicores > grant.maxCpuMillicores) ||
          (grant.maxMemoryBytes != null && row.memoryBytes > grant.maxMemoryBytes) ||
          (grant.maxStorageBytes != null && row.storageBytes > grant.maxStorageBytes)))) {
      throw problem(403, 'PEER_GRANT_DENIED', 'Peer compute grant does not authorize this reservation');
    }
  }
  const selfOrigin = row.requestingInstallationId === policy.installationId && row.workloadCategory !== 'diagnostic';
  if (renewal && !selfOrigin) {
    await tx.$executeRaw`SELECT id FROM compute_scheduler_config WHERE "organizationId" = ${orgId} FOR SHARE`;
    const config = await tx.computeSchedulerConfig.findUnique({ where: { organizationId: orgId } });
    if (!config?.resourceSharingEnabled || (row.workloadCategory === 'service_replica' && !config.serviceReplicationEnabled)) {
      throw conflict('RESERVATION_NOT_RENEWABLE', 'Sharing is disabled for this reservation');
    }
  }
  if (renewal && ((!policy.enabled && !selfOrigin) || policy.emergencyStopActive)) {
    throw conflict('RESERVATION_NOT_RENEWABLE', 'Contribution is disabled or emergency stop is active');
  }
  return row;
}
