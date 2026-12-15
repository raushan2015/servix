// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeWorkloadView } from '@servix/types';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { notFound } from '../../../../core/errors/problem.js';
import { mapWorkload } from '../../shared/compute-phase4-mapper.js';

@Injectable()
export class GetComputeWorkloadQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
  ) {}

  async run(id: string): Promise<ComputeWorkloadView> {
    const [row, identity, peers] = await Promise.all([
      this.db.computeWorkload.findUnique({
        where: { id },
        include: {
          attempts: { orderBy: { attemptNumber: 'asc' } },
          dependencies: { select: { dependsOnWorkloadId: true } },
          artifacts: { orderBy: { createdAt: 'asc' } },
        },
      }),
      this.db.connectIdentity.findFirst({ select: { installationId: true, displayName: true } }),
      this.prisma.connectPeer.findMany({ select: { peerInstallationId: true, displayName: true } }),
    ]);
    if (!row) throw notFound('Workload');

    const latestAttempt = row.attempts[row.attempts.length - 1];
    const allocation = latestAttempt?.allocationId
      ? await this.prisma.computeAllocation.findUnique({ where: { id: latestAttempt.allocationId } })
      : null;

    const names = new Map<string, string>();
    if (identity) names.set(identity.installationId, identity.displayName);
    for (const p of peers) names.set(p.peerInstallationId, p.displayName);

    return mapWorkload(row, names, allocation);
  }
}
