// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeReservationView } from '@servix/types';
import type { RenewComputeReservationInput } from '@servix/validation';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { conflict } from '../../../../core/errors/problem.js';
import { mapReservation } from '../../shared/compute-mapper.js';
import { authorizeReservation, type PeerReservationCaller } from '../reservation-access.js';

@Injectable()
export class RenewComputeReservationCommand {
  constructor(private readonly prisma: PrismaService, private readonly hostAgent: HostAgentClient) {}

  async execute(id: string, input: RenewComputeReservationInput, caller?: PeerReservationCaller): Promise<ComputeReservationView> {
    return this.renew(id, input, caller);
  }

  executeInternal(id: string, orgId: string, input: RenewComputeReservationInput) {
    return this.renew(id, input, undefined, orgId);
  }

  private async renew(id: string, input: RenewComputeReservationInput, caller?: PeerReservationCaller, internalOrgId?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await authorizeReservation(tx, id, caller, true, internalOrgId);
      if (existing.state !== 'accepted' && existing.state !== 'active') {
        throw conflict('RESERVATION_NOT_RENEWABLE', `Reservation in state "${existing.state}" cannot be renewed`);
      }
      const now = new Date();
      if (existing.expiresAt <= now) throw conflict('RESERVATION_EXPIRED', 'Reservation lease has already expired');
      return mapReservation(await tx.computeReservation.update({
        where: { id }, data: { renewedAt: now, expiresAt: new Date(now.getTime() + input.leaseSeconds * 1000) },
        include: { allocation: true },
      }));
    });
    if (result.state === 'active' && result.allocation && result.workloadCategory !== 'diagnostic') {
      const expected = Date.parse(result.expiresAt);
      const applied = await this.hostAgent.post<{ allocationId: string; leaseExpiresAt: number }>(
        '/v1/compute/workloads/renew-lease', { allocationId: result.allocation.id, leaseExpiresAt: expected },
      );
      if (applied.allocationId !== result.allocation.id || (result.workloadCategory === 'service_replica' && applied.leaseExpiresAt !== expected)) {
        throw conflict('LEASE_NOT_APPLIED', 'Runtime did not confirm the renewed lease');
      }
    }
    return result;
  }
}
