// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ServiceDependency, ServiceDetail } from '@servix/types';
import { Redis } from 'ioredis';
import { ENV, type Env } from '../../../config/env.js';
import { PanelAddress } from '../../../core/server-settings/panel-address.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { notFound } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { readHttpStats, readRecentRequests } from '../../../core/metrics/http-metrics.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import { HOST_AGENT, serviceMeta, slugify } from '../shared/service-catalog.js';
import { toServiceItem } from '../shared/service-mapper.js';

/** GET /systems/services/:key — System Inspector (overview, metrics, logs, config). */
@Injectable()
export class GetServiceQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
    private readonly address: PanelAddress,
    private readonly agent: HostAgentClient,
  ) {}

  async run(key: string): Promise<ServiceDetail> {
    const rows = await this.db.service.findMany();
    const row = rows.find((r) => slugify(r.name) === key || r.id === key);
    if (!row) throw notFound('Service');
    const item = toServiceItem(row);
    const meta = serviceMeta(row.name);
    const isApi = meta.probe === 'api';
    const http = isApi ? await readHttpStats(this.redis) : null;

    const dependencies: ServiceDependency[] = await Promise.all(
      meta.dependsOn.map(async (name): Promise<ServiceDependency> => {
        const dep = rows.find((r) => r.name === name);
        if (!dep) return { name, status: 'disconnected' };
        return { name, status: dep.status === 'online' ? 'connected' : dep.status === 'warning' ? 'degraded' : 'disconnected' };
      }),
    );

    return {
      ...item,
      slug: row.name === 'Control Plane API' ? 'servix-api' : slugify(row.name),
      requests24h: http?.requests ?? null,
      avgLatencyMs: http?.avgLatencyMs ?? null,
      errorRatePct: http?.errorRatePct ?? null,
      requestsByHour: http?.byHour ?? null,
      dependencies,
      config: await this.config(row.name, item),
      logs: isApi ? await readRecentRequests(this.redis) : [],
    };
  }

  /** Non-secret runtime settings only. */
  private async config(name: string, item: { type: string; version: string | null; endpoint: string | null }): Promise<[string, string][]> {
    const base: [string, string][] = [
      ['Type', item.type],
      ['Version', item.version ?? '—'],
    ];
    if (name === 'Control Plane API') {
      return [
        ...base,
        ['Environment', this.env.NODE_ENV],
        ['Listen', `${this.env.API_HOST}:${this.env.API_PORT}`],
        ['Public URL', this.address.url()],
        ['Rate limit', `${this.env.API_RATE_LIMIT_PER_MIN} req/min`],
        ['Log level', this.env.LOG_LEVEL],
        ['Node.js', process.version],
      ];
    }
    if (name === 'PostgreSQL') {
      const [row] = await this.db.$queryRaw<{ size: string; conns: string; max: string }[]>`
        SELECT pg_size_pretty(pg_database_size(current_database())) AS size,
               (SELECT count(*)::text FROM pg_stat_activity WHERE datname = current_database()) AS conns,
               current_setting('max_connections') AS max`;
      return [...base, ['Database size', row?.size ?? '—'], ['Connections', `${row?.conns ?? '?'} / ${row?.max ?? '?'}`]];
    }
    if (name === 'Redis') {
      const info = await this.redis.info();
      const field = (k: string) => new RegExp(`^${k}:(.*)$`, 'm').exec(info)?.[1]?.trim() ?? '—';
      return [...base, ['Memory used', field('used_memory_human')], ['Clients', field('connected_clients')], ['Keys (db0)', field('db0').split(',')[0]?.replace('keys=', '') ?? '0']];
    }
    if (name === HOST_AGENT) return [...base, ['Socket', this.env.HOST_AGENT_SOCKET]];
    return item.endpoint ? [...base, ['Endpoint', item.endpoint]] : base;
  }
}
