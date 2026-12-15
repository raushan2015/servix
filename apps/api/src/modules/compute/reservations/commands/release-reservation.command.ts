// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeReservationView } from '@servix/types';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { notFound } from '../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { mapReservation } from '../../shared/compute-mapper.js';
import { authorizeReservation, lockReservation, type PeerReservationCaller } from '../reservation-access.js';
import { finishCleanup, needsCleanup, releaseReason, terminateAllocation } from '../reservation-cleanup.js';

@Injectable()
export class ReleaseComputeReservationCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(id: string, caller?: PeerReservationCaller): Promise<ComputeReservationView> {
    const orgId = caller?.orgId ?? currentOrgId();
    return this.releaseWithLookup(id, orgId, (tx) => authorizeReservation(tx, id, caller, false));
  }

  /**
   * Internal destination-host release used only by ComputeWorkloadOrchestratorService after
   * local/peer container termination or API-restart crash reconciliation (never exposed to HTTP).
   */
  async executeInternal(id: string, orgId: string): Promise<ComputeReservationView> {
    return this.releaseWithLookup(id, orgId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_contribution_policy WHERE "organizationId" = ${orgId} FOR UPDATE`;
      const row = await lockReservation(tx, id, orgId);
      if (!row) throw notFound('Reservation');
      return row;
    });
  }

  private async releaseWithLookup(
    id: string,
    orgId: string,
    lookup: (tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0]) => ReturnType<typeof authorizeReservation>,
  ): Promise<ComputeReservationView> {
    const claim = await this.prisma.$transaction(async (tx) => {
      const row = await lookup(tx);
      if (needsCleanup(row.allocation)) {
        await tx.computeReservation.update({ where: { id }, data: { state: 'reconciling', revokedReason: releaseReason } });
        return { row, allocation: row.allocation, released: false };
      }
      if (['released', 'expired', 'revoked', 'rejected'].includes(row.state)) return { row, released: false };
      const updated = await tx.computeReservation.update({
        where: { id }, data: { state: 'released', releasedAt: new Date() }, include: { allocation: true },
      });
      return { row: updated, released: true };
    });

    const result = claim.allocation
      ? await finishCleanup(this.prisma, orgId, id, claim.allocation.id, await terminateAllocation(this.hostAgent, claim.allocation))
      : claim;
    if (!result.row) throw notFound('Reservation');
    if (result.released) this.bus.emit('compute.reservation_released', {
      orgId, actor: currentActor(), reservationId: id, destinationInstallationId: result.row.destinationInstallationId,
    });
    return mapReservation(result.row);
  }
}
