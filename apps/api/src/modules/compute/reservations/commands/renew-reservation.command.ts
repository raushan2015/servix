import { Injectable } from '@nestjs/common';
import type { ComputeReservationView } from '@servix/types';
import type { RenewComputeReservationInput } from '@servix/validation';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { conflict } from '../../../../core/errors/problem.js';
import { mapReservation } from '../../shared/compute-mapper.js';
import { authorizeReservation, type PeerReservationCaller } from '../reservation-access.js';

@Injectable()
export class RenewComputeReservationCommand {
  constructor(private readonly prisma: PrismaService) {}

  async execute(id: string, input: RenewComputeReservationInput, caller?: PeerReservationCaller): Promise<ComputeReservationView> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await authorizeReservation(tx, id, caller, true);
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
  }
}
