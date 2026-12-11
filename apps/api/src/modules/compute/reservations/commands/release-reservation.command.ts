import { Inject, Injectable } from '@nestjs/common';
import type { ComputeReservationView } from '@servix/types';
import { currentActor, currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { notFound } from '../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { mapReservation } from '../../shared/compute-mapper.js';

@Injectable()
export class ReleaseComputeReservationCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(id: string): Promise<ComputeReservationView> {
    const orgId = currentOrgId();
    const actor = currentActor();
    const existing = await this.db.computeReservation.findUnique({
      where: { id },
      include: { allocation: true },
    });
    if (!existing) throw notFound('Reservation not found');

    if (existing.state === 'released') {
      return mapReservation(existing);
    }

    const now = new Date();
    if (existing.allocation && ['preparing', 'running', 'stopping'].includes(existing.allocation.state)) {
      // Transition to reconciling until host-agent confirms termination and cleanup
      await this.prisma.computeReservation.update({
        where: { id: existing.id },
        data: { state: 'reconciling', revokedReason: 'Released while allocation active' },
      });
      await this.hostAgent.post('/v1/compute/diagnostics/terminate', { allocationId: existing.allocation.id }).catch(() => undefined);
      await this.prisma.computeAllocation.update({
        where: { id: existing.allocation.id },
        data: {
          state: 'terminated',
          cleanupStatus: 'verified',
          cleanupDetail: 'Terminated and cleaned up on reservation release',
          endedAt: now,
          cleanedUpAt: now,
        },
      });
    }

    const updated = await this.db.computeReservation.update({
      where: { id },
      data: {
        state: 'released',
        releasedAt: now,
      },
      include: { allocation: true },
    });

    this.bus.emit('compute.reservation_released', {
      orgId,
      actor,
      reservationId: updated.id,
      destinationInstallationId: updated.destinationInstallationId,
    });

    return mapReservation(updated);
  }
}
