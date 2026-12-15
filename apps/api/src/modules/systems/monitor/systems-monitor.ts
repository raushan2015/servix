// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { ServiceState } from '@servix/types';
import { Redis } from 'ioredis';
import { ENV, type Env } from '../../../config/env.js';
import { APP_VERSION } from '../../../core/app-version.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import { availabilityPct, recordCheck, renameHistory } from '../shared/availability.js';
import { probe, type ProbeResult } from '../shared/probes.js';
import { HOST_AGENT, RETIRED_SERVICES, SERVICE_CATALOG, WORKER, WORKER_OLD_NAME, type ProbeKind } from '../shared/service-catalog.js';

const INTERVAL_MS = 60_000;
const PROBED = Object.entries(SERVICE_CATALOG).filter(([, m]) => m.probe) as [string, { probe: ProbeKind }][];

/**
 * Service registry heartbeats: once a minute, measure every
 * component that runs in this stack, write it to the `service` table, keep the
 * 30-day availability, and raise/resolve alerts + system events on changes.
 * Runs without a request, so it uses the unscoped client across organizations.
 */
@Injectable()
export class SystemsMonitor implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('SystemsMonitor');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
    private readonly bus: DomainEventBus,
    private readonly agent: HostAgentClient,
  ) {}

  onApplicationBootstrap() {
    if (this.env.NODE_ENV === 'test') return;
    const tick = () => this.runOnce().catch((err: unknown) => this.logger.warn(`Monitor run failed: ${String(err)}`));
    setTimeout(() => void this.recordDeploy().then(tick), 3_000).unref();
    this.timer = setInterval(tick, INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /**
   * The registry belongs to the server owner's organization: add the rows for
   * what this stack runs, and drop rows of components that never existed.
   */
  private async syncRegistry() {
    await this.prisma.service.deleteMany({ where: { name: { in: RETIRED_SERVICES } } });
    // Nothing measures an endpoint: one there was made up by the demo seed of installs before 2026-10-06 ("https://api.techshan.ai").
    await this.prisma.service.updateMany({ where: { endpoint: { not: null } }, data: { endpoint: null } });
    // An alert of a component that is gone can never be resolved by it coming back.
    await this.prisma.alert.updateMany({ where: { title: { in: RETIRED_SERVICES.map((n) => `${n} offline`) }, resolvedAt: null }, data: { resolvedAt: new Date() } });
    if (await this.prisma.service.count({ where: { name: WORKER_OLD_NAME } })) {
      await this.prisma.service.deleteMany({ where: { name: WORKER } });
      await this.prisma.service.updateMany({ where: { name: WORKER_OLD_NAME }, data: { name: WORKER } });
      await renameHistory(this.redis, WORKER_OLD_NAME, WORKER);
    }
    const owners = await this.prisma.organization.findMany({ where: { hostOwner: true }, select: { id: true } });
    const names = Object.keys(SERVICE_CATALOG).filter((n) => this.agent.configured || n !== HOST_AGENT);
    if (!owners.length) return;
    await this.prisma.service.createMany({
      data: owners.flatMap((o) => names.map((name) => ({ organizationId: o.id, name, type: SERVICE_CATALOG[name]!.type }))),
      skipDuplicates: true,
    });
  }

  /** Probe everything once; returns the results by service name (used by the Health Check action too). */
  async runOnce(): Promise<Map<string, ProbeResult>> {
    await this.syncRegistry();
    const deps = { prisma: this.prisma, redis: this.redis, agent: this.agent };
    const results = new Map<string, ProbeResult>();
    const byKind = new Map<ProbeKind, Promise<ProbeResult>>();
    for (const [name, { probe: kind }] of PROBED) {
      if (!byKind.has(kind)) byKind.set(kind, probe(kind, deps));
      results.set(name, await byKind.get(kind)!);
    }
    const now = new Date();
    const rows = await this.prisma.service.findMany({ where: { name: { in: PROBED.map(([name]) => name) } } });
    const availability = new Map<string, number | null>();
    for (const [key, r] of results) {
      await recordCheck(this.redis, key, r.ok, now);
      availability.set(key, await availabilityPct(this.redis, key, now));
    }

    for (const row of rows) {
      const key = row.name;
      const r = results.get(key)!;
      const status: ServiceState = !r.ok ? 'offline' : r.warning ? 'warning' : 'online';
      await this.prisma.service.update({
        where: { id: row.id },
        data: {
          status,
          ...(r.ok && { version: r.version ?? row.version, startedAt: r.startedAt ?? row.startedAt, cpuPct: r.cpuPct ?? null, memoryMb: r.memoryMb ?? null, lastSeenAt: now }),
          uptimePct: availability.get(key) ?? row.uptimePct,
        },
      });
      if (row.status !== status) await this.onTransition(row.organizationId, row.name, row.status, status, r);
    }
    return results;
  }

  private async onTransition(orgId: string, name: string, from: ServiceState, to: ServiceState, r: ProbeResult) {
    const alertTitle = `${name} offline`;
    if (to === 'offline') {
      const open = await this.prisma.alert.findFirst({ where: { organizationId: orgId, title: alertTitle, resolvedAt: null } });
      if (!open) {
        const alert = await this.prisma.alert.create({ data: { organizationId: orgId, severity: 'critical', title: alertTitle } });
        this.bus.emit('system.alert_raised', { orgId, actor: { type: 'system', id: null, name: 'Systems monitor' }, alertId: alert.id, title: alertTitle, severity: 'critical' });
      }
      await this.prisma.systemEvent.create({ data: { organizationId: orgId, kind: 'alert', title: `${name} went offline`, detail: r.detail ?? null, severity: 'critical' } });
    } else if (to === 'warning') {
      const title = `${name} needs attention`;
      const open = await this.prisma.alert.findFirst({ where: { organizationId: orgId, title, resolvedAt: null } });
      if (!open) {
        const alert = await this.prisma.alert.create({ data: { organizationId: orgId, severity: 'warning', title } });
        this.bus.emit('system.alert_raised', { orgId, actor: { type: 'system', id: null, name: 'Systems monitor' }, alertId: alert.id, title, severity: 'warning' });
      }
      await this.prisma.systemEvent.create({ data: { organizationId: orgId, kind: 'alert', title, detail: r.warning ?? null, severity: 'warning' } });
      // It answers again after having been away: that alert is over.
      if (from === 'offline') await this.prisma.alert.updateMany({ where: { organizationId: orgId, title: alertTitle, resolvedAt: null }, data: { resolvedAt: new Date() } });
    } else if (from === 'offline') {
      await this.prisma.alert.updateMany({ where: { organizationId: orgId, title: alertTitle, resolvedAt: null }, data: { resolvedAt: new Date() } });
      await this.prisma.systemEvent.create({ data: { organizationId: orgId, kind: 'health', title: `${name} is back online`, detail: r.version ? `Version ${r.version}` : null, severity: 'success' } });
    }
    // Whatever it turned into, it is no longer in need of attention.
    if (from === 'warning' && to !== 'warning') await this.prisma.alert.updateMany({ where: { organizationId: orgId, title: `${name} needs attention`, resolvedAt: null }, data: { resolvedAt: new Date() } });
  }

  /** "Deployment successful" once per new API version, for every organization with a registry. */
  private async recordDeploy() {
    const detail = `servix-api ${APP_VERSION}`;
    const orgs = await this.prisma.service.findMany({ where: { name: 'Control Plane API' }, select: { organizationId: true } });
    for (const { organizationId } of orgs) {
      const last = await this.prisma.systemEvent.findFirst({ where: { organizationId, kind: 'deploy' }, orderBy: { createdAt: 'desc' } });
      if (last?.detail === detail) continue;
      await this.prisma.systemEvent.create({ data: { organizationId, kind: 'deploy', title: 'Deployment successful', detail, severity: 'success' } });
    }
  }
}
