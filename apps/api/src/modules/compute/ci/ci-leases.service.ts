// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { CiDemand } from '@servix/types';
import { createComputeReservationSchema } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { CreateComputeReservationCommand } from '../reservations/commands/create-reservation.command.js';
import { ReleaseComputeReservationCommand } from '../reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from '../reservations/commands/renew-reservation.command.js';
import { ComputePolicyService } from '../shared/compute-policy.service.js';

@Injectable()
export class CiLeasesService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(private agent: HostAgentClient, private db: PrismaService, private identity: ConnectIdentityService,
    private policy: ComputePolicyService, private create: CreateComputeReservationCommand,
    private renew: RenewComputeReservationCommand, private release: ReleaseComputeReservationCommand) {}

  onApplicationBootstrap() {
    if (!this.agent.configured) return;
    this.timer = setInterval(() => {
      if (this.busy) return;
      this.busy = true;
      void this.sync().catch(() => {
        // A disconnected agent stops its guest at the last confirmed deadline.
      }).finally(() => { this.busy = false; });
    }, 10000);
    this.timer.unref();
  }

  onModuleDestroy() { clearInterval(this.timer); }

  async sync() {
    const { demand } = await this.agent.get<{ demand: CiDemand | null }>('/v1/ci/demand');
    if (!demand) return;
    const { orgId, request, leaseId } = demand;
    const reply = (value: object) => this.agent.post<{ accepted: boolean }>('/v1/ci/lease', { orgId, request, leaseId, ...value });
    if (!orgId || orgId !== await this.identity.hostOwnerOrgId()) return reply(demand.finished ? { release: true } : { stop: true });
    const idempotencyKey = 'github-ci-' + request;
    if (leaseId) {
      const row = await this.db.computeReservation.findFirst({ where: { id: leaseId, organizationId: orgId, idempotencyKey } });
      if (!row || row.requestingInstallationId !== row.destinationInstallationId || row.workloadCategory !== 'batch') {
        return reply(demand.finished ? { release: true } : { stop: true });
      }
      if (demand.finished) {
        await this.release.executeInternal(leaseId, orgId);
        return reply({ release: true });
      }
      if (row.state !== 'accepted' || row.expiresAt.getTime() <= Date.now()) return reply({ stop: true });
    }
    const where = { organizationId: orgId };
    const [p, cfg] = await Promise.all([
      this.db.computeContributionPolicy.findUnique({ where }), this.db.computeSchedulerConfig.findUnique({ where }),
    ]);
    if (!p?.enabled || p.emergencyStopActive || !cfg?.resourceSharingEnabled || p.mode === 'disabled' ||
        !p.allowedWorkloadCategories.includes('batch') || !p.allowedRuntimes.includes('restricted_host') ||
        p.maxMemoryBytes < 8 * 2 ** 30 || p.maxStorageBytes < 50 * 2 ** 30 || p.maxPids < 30) return reply({ stop: true });
    const cores = Math.min(demand.cores, Math.floor(p.maxCpuMillicores / 1000), p.maxPids - 28);
    if (cores < 2 || (leaseId && cores !== demand.cores)) return reply({ stop: true });
    if (leaseId) {
      if ((demand.expires ?? 0) > Date.now() + 120000) return;
      const renewed = await this.renew.executeInternal(leaseId, orgId, { leaseSeconds: 180 });
      return reply({ expires: Date.parse(renewed.expiresAt), cores });
    }
    const { capacity } = await this.policy.refreshLocalSnapshot(orgId);
    if (!capacity.eligible || capacity.enforceableCpuMillicores < 1800 || capacity.enforceableMemoryBytes < 8 * 2 ** 30 || capacity.eligibleStorageBytes < 50 * 2 ** 30) return reply({ wait: true });
    const input = createComputeReservationSchema.parse({
      idempotencyKey, workloadCategory: 'batch', runtime: 'restricted_host',
      cpuMillicores: Math.min(cores * 1000, Math.max(1800, Math.floor((capacity.enforceableCpuMillicores - 250) / 100) * 100)),
      memoryBytes: 8 * 2 ** 30, storageBytes: 50 * 2 ** 30, pidsLimit: 28 + cores, leaseSeconds: 180,
    });
    const lease = await this.create.execute({ orgId, input }).catch(() => null);
    if (lease?.state !== 'accepted') return reply({ wait: true });
    const result = await reply({ leaseId: lease.id, expires: Date.parse(lease.expiresAt), cores });
    if (!result.accepted) await this.release.executeInternal(lease.id, orgId);
  }
}
