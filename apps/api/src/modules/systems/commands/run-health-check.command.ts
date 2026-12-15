// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { HealthCheckResult } from '@servix/types';
import { Redis } from 'ioredis';
import { currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { notFound } from '../../../core/errors/problem.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import { SystemsMonitor } from '../monitor/systems-monitor.js';
import { probe } from '../shared/probes.js';
import { serviceMeta, slugify } from '../shared/service-catalog.js';

/**
 * POST /systems/services/:key/health-check — probes the service and each of
 * its dependencies now, refreshes the registry, and logs a system event.
 * Services that are not measured by this stack report their last heartbeat.
 */
@Injectable()
export class RunHealthCheckCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly monitor: SystemsMonitor,
    private readonly agent: HostAgentClient,
  ) {}

  async execute(key: string): Promise<HealthCheckResult> {
    const rows = await this.db.service.findMany();
    const row = rows.find((r) => slugify(r.name) === key || r.id === key);
    if (!row) throw notFound('Service');
    const meta = serviceMeta(row.name);
    const results = await this.monitor.runOnce();

    const checks: HealthCheckResult['checks'] = [];
    for (const name of [row.name, ...meta.dependsOn]) {
      const r = results.get(name);
      if (r) {
        checks.push({ name, ok: r.ok, ms: r.ms, detail: r.detail });
        continue;
      }
      const dep = rows.find((x) => x.name === name);
      if (dep) {
        const seen = dep.lastSeenAt ? Math.round((Date.now() - dep.lastSeenAt.getTime()) / 60_000) : null;
        checks.push({ name, ok: dep.status !== 'offline', ms: 0, detail: seen == null ? 'No heartbeat yet' : `Last heartbeat ${seen} min ago` });
      } else if (!meta.probe || name !== row.name) {
        const kind = serviceMeta(name).probe;
        const r2 = kind ? await probe(kind, { prisma: this.prisma, redis: this.redis, agent: this.agent }) : null;
        checks.push({ name, ok: r2?.ok ?? true, ms: r2?.ms ?? 0, detail: r2?.detail });
      }
    }
    const ok = checks.every((c) => c.ok);
    await this.db.systemEvent.create({
      data: {
        organizationId: currentOrgId(),
        kind: 'health',
        title: `Health check ${ok ? 'passed' : 'failed'}: ${row.name}`,
        detail: `${checks.filter((c) => c.ok).length}/${checks.length} checks OK`,
        severity: ok ? 'success' : 'warning',
      },
    });
    return { service: row.name, ok, checks };
  }
}
