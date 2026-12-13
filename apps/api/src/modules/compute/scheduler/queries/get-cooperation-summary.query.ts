import { Inject, Injectable } from '@nestjs/common';
import type { ComputeCooperationSummaryView } from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { mapAssistanceSession, mapSchedulingDecision } from '../../shared/compute-phase4-mapper.js';
import { ComputeSchedulerService } from '../scheduler.service.js';

@Injectable()
export class GetComputeCooperationSummaryQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly scheduler: ComputeSchedulerService,
  ) {}

  async run(): Promise<ComputeCooperationSummaryView> {
    const orgId = currentOrgId();
    const [scheduler, overload, sessions, decisions, identity, peers] = await Promise.all([
      this.scheduler.getConfig(orgId),
      this.scheduler.evaluateOverload(orgId, { recordTransition: false }),
      this.db.computeAssistanceSession.findMany({ orderBy: { updatedAt: 'desc' }, take: 50 }),
      this.db.computeSchedulingDecision.findMany({ orderBy: { createdAt: 'desc' }, take: 40 }),
      this.db.connectIdentity.findFirst({ select: { installationId: true, displayName: true } }),
      this.prisma.connectPeer.findMany({ select: { peerInstallationId: true, displayName: true } }),
    ]);

    const workloadIds = [...new Set(decisions.map((d) => d.workloadId).filter((v): v is string => Boolean(v)))];
    const workloadRows = workloadIds.length
      ? await this.prisma.computeWorkload.findMany({ where: { id: { in: workloadIds } }, select: { id: true, name: true } })
      : [];
    const workloadNames = new Map(workloadRows.map((w) => [w.id, w.name]));

    const names = new Map<string, string>();
    if (identity) names.set(identity.installationId, identity.displayName);
    for (const p of peers) names.set(p.peerInstallationId, p.displayName);

    let totalTasksOffloaded = 0;
    let totalTasksExecutedForPeers = 0;
    let totalCpuContributedMillicores = 0;
    let totalMemoryContributedBytes = 0;
    let totalCpuConsumedMillicores = 0;
    let totalMemoryConsumedBytes = 0;
    const activeRequestingPeers = new Set<string>();
    const activeProvidingPeers = new Set<string>();

    for (const s of sessions) {
      if (s.role === 'requester') {
        totalTasksOffloaded += s.tasksTransferred;
        totalCpuConsumedMillicores += s.cpuMillicoresContributed;
        totalMemoryConsumedBytes += Number(s.memoryBytesContributed);
        if (s.state === 'active') activeProvidingPeers.add(s.remoteInstallationId);
      } else {
        totalTasksExecutedForPeers += s.tasksTransferred;
        totalCpuContributedMillicores += s.cpuMillicoresContributed;
        totalMemoryContributedBytes += Number(s.memoryBytesContributed);
        if (s.state === 'active') activeRequestingPeers.add(s.remoteInstallationId);
      }
    }

    return {
      installationId: scheduler.installationId,
      overload,
      scheduler,
      activeRequestingPeers: activeRequestingPeers.size,
      activeProvidingPeers: activeProvidingPeers.size,
      totalTasksOffloaded,
      totalTasksExecutedForPeers,
      totalCpuContributedMillicores,
      totalMemoryContributedBytes,
      totalCpuConsumedMillicores,
      totalMemoryConsumedBytes,
      sessions: sessions.map((s) => mapAssistanceSession(s, names)),
      recentDecisions: decisions.map((d) => mapSchedulingDecision(d, names, workloadNames)),
    };
  }
}
