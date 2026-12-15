// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { SettingsOverview } from '@servix/types';
import { ENV, type Env } from '../../../config/env.js';
import { APP_VERSION } from '../../../core/app-version.js';
import { currentOrgId, currentTimezone } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';

type Status = SettingsOverview['status'][number];

/** GET /settings/overview — System Status + System Information from the live registry and runtime. */
@Injectable()
export class SettingsOverviewQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async run(): Promise<SettingsOverview> {
    const [services, org] = await Promise.all([
      this.db.service.findMany({ where: { name: { in: ['PostgreSQL', 'Control Plane API', 'Worker'] } }, select: { name: true, status: true, version: true } }),
      this.db.organization.findUniqueOrThrow({ where: { id: currentOrgId() }, select: { slug: true, website: true } }),
    ]);
    const svc = (name: string) => services.find((s) => s.name === name);
    const fromService = (key: Status['key'], label: string, name: string): Status => {
      const s = svc(name);
      return { key, label, state: !s ? 'not_configured' : s.status === 'online' ? 'online' : s.status === 'warning' ? 'degraded' : 'offline', detail: s?.version ?? null };
    };
    const pg = svc('PostgreSQL');
    return {
      status: [
        fromService('database', 'Database', 'PostgreSQL'),
        fromService('api', 'API Services', 'Control Plane API'),
        fromService('jobs', 'Background Jobs', 'Worker'),
      ],
      info: {
        version: APP_VERSION,
        environment: this.env.NODE_ENV === 'production' ? 'Production' : this.env.NODE_ENV === 'test' ? 'Test' : 'Development',
        tenant: org.website ? new URL(org.website).host : org.slug,
        database: pg?.version ? `PostgreSQL ${pg.version.replace(/^v/, '')}` : 'PostgreSQL',
        serverTime: new Date().toISOString(),
        timezone: currentTimezone(),
        uptimeSeconds: Math.round(process.uptime()),
      },
    };
  }
}
