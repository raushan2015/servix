// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { SystemsOverview } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { SERVICE_CATALOG } from '../shared/service-catalog.js';

/** Infrastructure = the measured core of this stack. */
const CORE = Object.entries(SERVICE_CATALOG).filter(([, m]) => m.probe && m.probe !== 'in-api').map(([name]) => name);

const round1 = (n: number) => Math.round(n * 10) / 10;

/** GET /systems/overview — the KPI cards. */
@Injectable()
export class SystemsOverviewQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(): Promise<SystemsOverview> {
    const [services, alerts] = await Promise.all([
      this.db.service.findMany({ select: { name: true, status: true, uptimePct: true, startedAt: true } }),
      this.db.alert.groupBy({ by: ['severity'], where: { resolvedAt: null }, _count: true }),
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
        // Since the longest-running core component came up.
        since: started.length ? new Date(Math.min(...started.map((d) => d.getTime()))).toISOString() : null,
      },
    };
  }
}
