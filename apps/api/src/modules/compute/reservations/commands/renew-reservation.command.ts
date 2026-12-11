import { Inject, Injectable } from '@nestjs/common';
import type { ComputeReservationView } from '@servix/types';
import type { RenewComputeReservationInput } from '@servix/validation';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { conflict, notFound } from '../../../../core/errors/problem.js';
import { mapReservation } from '../../shared/compute-mapper.js';

@Injectable()
export class RenewComputeReservationCommand {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async execute(id: string, input: RenewComputeReservationInput): Promise<ComputeReservationView> {
    const existing = await this.db.computeReservation.findUnique({
      where: { id },
      include: { allocation: true },
    });
    if (!existing) throw notFound('Reservation not found');
    if (existing.state !== 'accepted' && existing.state !== 'active') {
      throw conflict('RESERVATION_NOT_RENEWABLE', `Reservation in state "${existing.state}" cannot be renewed`);
    }
    const now = new Date();
    if (existing.expiresAt <= now) {
      throw conflict('RESERVATION_EXPIRED', 'Reservation lease has already expired');
    }

    const updated = await this.db.computeReservation.update({
      where: { id },
      data: {
        renewedAt: now,
        expiresAt: new Date(now.getTime() + input.leaseSeconds * 1000),
      },
      include: { allocation: true },
    });
    return mapReservation(updated);
  }
}
