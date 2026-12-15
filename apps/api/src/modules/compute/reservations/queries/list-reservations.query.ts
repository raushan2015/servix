// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeReservationView } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { mapReservation } from '../../shared/compute-mapper.js';

@Injectable()
export class ListComputeReservationsQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
  ) {}

  async run(limit = 50): Promise<ComputeReservationView[]> {
    const orgId = currentOrgId();
    const [rows, identity, peers] = await Promise.all([
      this.db.computeReservation.findMany({
        include: { allocation: true },
        orderBy: { createdAt: 'desc' },
        take: Math.min(200, Math.max(1, limit)),
      }),
      this.prisma.connectIdentity.findUnique({ where: { organizationId: orgId } }),
      this.prisma.connectPeer.findMany({ where: { organizationId: orgId }, select: { peerInstallationId: true, displayName: true } }),
    ]);

    const names = new Map<string, string>();
    if (identity) names.set(identity.installationId, identity.displayName);
    for (const p of peers) names.set(p.peerInstallationId, p.displayName);

    return rows.map((r) => mapReservation(r, names));
  }
}
