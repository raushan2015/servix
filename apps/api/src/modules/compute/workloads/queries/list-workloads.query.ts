// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeWorkloadView } from '@servix/types';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { mapWorkload } from '../../shared/compute-phase4-mapper.js';

@Injectable()
export class ListComputeWorkloadsQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
  ) {}

  async run(opts?: { limit?: number; batchId?: string; state?: string }): Promise<ComputeWorkloadView[]> {
    const [rows, identity, peers] = await Promise.all([
      this.db.computeWorkload.findMany({
        where: {
          ...(opts?.batchId ? { batchId: opts.batchId } : {}),
          ...(opts?.state ? { state: opts.state } : {}),
        },
        include: {
          attempts: { orderBy: { attemptNumber: 'desc' }, take: 5 },
          dependencies: { select: { dependsOnWorkloadId: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: opts?.limit ?? 100,
      }),
      this.db.connectIdentity.findFirst({ select: { installationId: true, displayName: true } }),
      this.prisma.connectPeer.findMany({ select: { peerInstallationId: true, displayName: true } }),
    ]);

    const names = new Map<string, string>();
    if (identity) names.set(identity.installationId, identity.displayName);
    for (const p of peers) names.set(p.peerInstallationId, p.displayName);

    return rows.map((r) => mapWorkload(r, names));
  }
}
