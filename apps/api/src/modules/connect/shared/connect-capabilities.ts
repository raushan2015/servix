// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type {
  ContainerItem,
  DockerSummary,
  HistoryWindow,
  HostActivityItem,
  HostHistory,
  HostOverview,
  RemoteCapabilityName,
  ServiceItem,
  ServicesOverview,
  SystemEventItem,
  SystemResources,
  SystemsOverview,
  VmItem,
  VmSummary,
} from '@servix/types';
import type { Area, Permission } from '@servix/permissions';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { ResourceSampler } from '../../systems/shared/resource-sampler.js';
import { SERVICE_CATALOG } from '../../systems/shared/service-catalog.js';
import { toServiceItem } from '../../systems/shared/service-mapper.js';

const CORE = Object.entries(SERVICE_CATALOG)
  .filter(([, m]) => m.probe && m.probe !== 'in-api')
  .map(([name]) => name);
const ORDER = Object.keys(SERVICE_CATALOG);
const round1 = (n: number) => Math.round(n * 10) / 10;

export interface CapabilitySpec {
  scope: 'monitoring:read' | 'systems:read' | 'docker:summary' | 'vms:summary' | 'services:read';
  localPermission: Permission;
  localArea?: Area;
}

export const CAPABILITY_SPECS: Record<RemoteCapabilityName, CapabilitySpec> = {
  'server.overview': { scope: 'monitoring:read', localPermission: 'server:read' },
  'server.history': { scope: 'monitoring:read', localPermission: 'server:read' },
  'server.activity': { scope: 'monitoring:read', localPermission: 'server:read' },
  'server.docker.summary': { scope: 'docker:summary', localPermission: 'server:read', localArea: 'docker' },
  'server.docker.containers': { scope: 'docker:summary', localPermission: 'server:read', localArea: 'docker' },
  'server.vms.summary': { scope: 'vms:summary', localPermission: 'server:read', localArea: 'vms' },
  'server.vms.list': { scope: 'vms:summary', localPermission: 'server:read', localArea: 'vms' },
  'server.services.overview': { scope: 'services:read', localPermission: 'server:read', localArea: 'settings' },
  'systems.overview': { scope: 'systems:read', localPermission: 'systems:read' },
  'systems.services': { scope: 'systems:read', localPermission: 'systems:read' },
  'systems.resources': { scope: 'systems:read', localPermission: 'systems:read' },
  'systems.events': { scope: 'systems:read', localPermission: 'systems:read' },
  'systems.alerts': { scope: 'systems:read', localPermission: 'systems:read' },
};

/** Executes strictly allowlisted read-only monitoring capabilities locally and sanitizes sensitive fields before peer transmission. */
@Injectable()
export class ConnectCapabilitiesService {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly prisma: PrismaService,
    private readonly sampler: ResourceSampler,
  ) {}

  async executeLocal(
    orgId: string,
    capability: RemoteCapabilityName,
    params: { window?: string; limit?: number } = {},
  ): Promise<unknown> {
    switch (capability) {
      case 'server.overview':
        return this.agent.get<HostOverview>('/v1/overview');

      case 'server.history': {
        const w: HistoryWindow =
          params.window === '6h' || params.window === '1d' || params.window === '7d' ? params.window : '1h';
        return this.agent.get<HostHistory>(`/v1/history?window=${w}`);
      }

      case 'server.activity': {
        const limit = Math.min(50, Math.max(1, params.limit ?? 10));
        const items = await this.agent.get<HostActivityItem[]>(`/v1/activity?limit=${limit}`, 15_000);
        // Strip raw SSH usernames and client IPs before cross-server sharing.
        return items.map((item) =>
          item.kind === 'login' || item.kind === 'login_failed'
            ? { ...item, detail: null }
            : item,
        );
      }

      case 'server.docker.summary':
        return this.agent.get<DockerSummary>('/v1/docker/summary', 30_000);

      case 'server.docker.containers': {
        const list = await this.agent.get<ContainerItem[]>('/v1/docker/containers', 30_000);
        return list.map((c) => ({ ...c, webUi: null }));
      }

      case 'server.vms.summary':
        return this.agent.get<VmSummary>('/v1/vms/summary');

      case 'server.vms.list': {
        const vms = await this.agent.get<VmItem[]>('/v1/vms');
        // Never expose local auto-created OS login usernames across peers.
        return vms.map((v) => ({ ...v, login: null, webUi: null }));
      }

      case 'server.services.overview': {
        const svcs = await this.agent.get<ServicesOverview>('/v1/services', 30_000);
        return { ...svcs, runtimes: {} };
      }

      case 'systems.overview':
        return this.systemsOverview(orgId);

      case 'systems.services': {
        const rows = await this.prisma.service.findMany({ where: { organizationId: orgId }, orderBy: { name: 'asc' } });
        const rank = (name: string) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length);
        return rows
          .sort((a, b) => rank(a.name) - rank(b.name))
          .map((r): ServiceItem => ({ ...toServiceItem(r), endpoint: null }));
      }

      case 'systems.resources': {
        const w = params.window === '24h' ? '24h' : 'now';
        return this.sampler.read(w) satisfies Promise<SystemResources>;
      }

      case 'systems.events': {
        const limit = Math.min(100, Math.max(1, params.limit ?? 20));
        const rows = await this.prisma.systemEvent.findMany({
          where: { organizationId: orgId },
          orderBy: { createdAt: 'desc' },
          take: limit,
        });
        return rows.map((r): SystemEventItem => ({
          id: r.id,
          kind: r.kind,
          title: r.title,
          detail: r.detail,
          severity: r.severity as SystemEventItem['severity'],
          createdAt: r.createdAt.toISOString(),
        }));
      }

      case 'systems.alerts': {
        const alerts = await this.prisma.alert.findMany({
          where: { organizationId: orgId, resolvedAt: null },
          orderBy: { createdAt: 'desc' },
        });
        return alerts.map((a) => ({
          id: a.id,
          severity: a.severity,
          title: a.title,
          createdAt: a.createdAt.toISOString(),
        }));
      }

      default:
        throw problem(400, 'CAPABILITY_NOT_SUPPORTED', `Unsupported remote capability: ${String(capability)}`);
    }
  }

  private async systemsOverview(orgId: string): Promise<SystemsOverview> {
    const [services, alerts] = await Promise.all([
      this.prisma.service.findMany({
        where: { organizationId: orgId },
        select: { name: true, status: true, uptimePct: true, startedAt: true },
      }),
      this.prisma.alert.groupBy({
        by: ['severity'],
        where: { organizationId: orgId, resolvedAt: null },
        _count: true,
      }),
    ]);
    const count = (s: string) => services.filter((x) => x.status === s).length;
    const withUptime = services.filter((s) => s.uptimePct != null);
    const health = withUptime.length ? round1(withUptime.reduce((a, s) => a + s.uptimePct!, 0) / withUptime.length) : 0;
    const alertCount = (s: string) => alerts.find((a) => a.severity === s)?._count ?? 0;
    const core = services.filter((s) => CORE.includes(s.name) && s.uptimePct != null);
    const started = core.map((s) => s.startedAt).filter((d): d is Date => !!d);
    return {
      health: { pct: Math.round(health), operational: count('offline') === 0 },
      services: { online: count('online'), total: services.length, warning: count('warning'), offline: count('offline') },
      alerts: { total: alerts.reduce((a, x) => a + x._count, 0), critical: alertCount('critical'), warning: alertCount('warning') },
      uptime: {
        pct: core.length ? round1(core.reduce((a, s) => a + s.uptimePct!, 0) / core.length) : 0,
        since: started.length ? new Date(Math.min(...started.map((d) => d.getTime()))).toISOString() : null,
      },
    };
  }
}
