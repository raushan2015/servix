// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ComputeWorkloadBatchView } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { mapBatch } from '../../shared/compute-phase4-mapper.js';

@Injectable()
export class ListComputeBatchesQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(limit = 50): Promise<ComputeWorkloadBatchView[]> {
    const batches = await this.db.computeWorkloadBatch.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    if (!batches.length) return [];

    const tasks = await this.db.computeWorkload.findMany({
      where: { batchId: { in: batches.map((b) => b.id) } },
      select: { batchId: true, state: true, originInstallationId: true, executionInstallationId: true },
    });

    const statsMap = new Map<string, { runningTasks: number; queuedTasks: number; localTasks: number; remoteTasks: number }>();
    for (const t of tasks) {
      if (!t.batchId) continue;
      const cur = statsMap.get(t.batchId) ?? { runningTasks: 0, queuedTasks: 0, localTasks: 0, remoteTasks: 0 };
      if (['preparing', 'running', 'collecting_results', 'reserving', 'transferring'].includes(t.state)) cur.runningTasks++;
      if (['queued', 'scheduling', 'retrying'].includes(t.state)) cur.queuedTasks++;
      if (t.executionInstallationId && t.executionInstallationId !== t.originInstallationId) cur.remoteTasks++;
      else if (t.executionInstallationId) cur.localTasks++;
      statsMap.set(t.batchId, cur);
    }

    return batches.map((b) => mapBatch(b, statsMap.get(b.id)));
  }
}
