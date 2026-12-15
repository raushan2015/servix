// Author: RAUSHAN KUMAR CHAUDHARY
import type { PrismaService } from '../../../core/database/prisma.service.js';
import type { Redis } from 'ioredis';
import { APP_VERSION } from '../../../core/app-version.js';
import type { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import type { ProbeKind } from './service-catalog.js';

export interface ProbeResult {
  ok: boolean;
  ms: number;
  version?: string;
  startedAt?: Date;
  cpuPct?: number | null;
  memoryMb?: number | null;
  detail?: string;
  /** It answers, but something about it needs a look soon (Redis close to its memory limit): shown as a warning, with an alert. */
  warning?: string;
}

const timed = async (fn: () => Promise<Omit<ProbeResult, 'ms'>>): Promise<ProbeResult> => {
  const t = performance.now();
  try {
    return { ...(await fn()), ms: Math.round(performance.now() - t) };
  } catch (err) {
    return { ok: false, ms: Math.round(performance.now() - t), detail: err instanceof Error ? err.message : String(err) };
  }
};

/** CPU % of this process since the previous call. */
let lastCpu = { usage: process.cpuUsage(), at: performance.now() };
function processCpuPct(): number {
  const usage = process.cpuUsage();
  const at = performance.now();
  const used = (usage.user - lastCpu.usage.user + usage.system - lastCpu.usage.system) / 1000;
  const pct = at > lastCpu.at ? (used / (at - lastCpu.at)) * 100 : 0;
  lastCpu = { usage, at };
  return Math.round(pct * 10) / 10;
}

const processStartedAt = new Date(Date.now() - process.uptime() * 1000);

/** Worker heartbeat written by apps/worker every 15 s (key expires after 45 s). */
export const WORKER_HEARTBEAT_KEY = 'heartbeat:worker';

export interface ProbeDeps {
  prisma: PrismaService;
  redis: Redis;
  agent: HostAgentClient;
}

const withV = (version?: string) => (version ? (/^\d/.test(version) ? `v${version}` : version) : undefined);

/** From 90% of its limit on; a Redis without a limit (0) is never full. */
export const redisNearlyFull = (used: number, max: number) => max > 0 && used / max >= 0.9;

export function probe(kind: ProbeKind, deps: ProbeDeps): Promise<ProbeResult> {
  switch (kind) {
    case 'api':
      return timed(async () => ({
        ok: true,
        version: APP_VERSION,
        startedAt: processStartedAt,
        cpuPct: processCpuPct(),
        memoryMb: Math.round(process.memoryUsage().rss / 1_048_576),
      }));
    case 'in-api':
      return timed(async () => ({ ok: true, version: APP_VERSION, startedAt: processStartedAt, cpuPct: null, memoryMb: null, detail: 'Runs inside the Control Plane API' }));
    case 'postgres':
      return timed(async () => {
        const [row] = await deps.prisma.$queryRaw<{ version: string; started: Date }[]>`SELECT current_setting('server_version') AS version, pg_postmaster_start_time() AS started`;
        return { ok: true, version: `v${row!.version.split(' ')[0]}`, startedAt: row!.started, cpuPct: null, memoryMb: null };
      });
    case 'redis':
      return timed(async () => {
        const info = await deps.redis.info();
        const field = (k: string) => new RegExp(`^${k}:(.*)$`, 'm').exec(info)?.[1]?.trim();
        return {
          ok: true,
          version: `v${field('redis_version')}`,
          startedAt: new Date(Date.now() - Number(field('uptime_in_seconds') ?? 0) * 1000),
          cpuPct: null,
          memoryMb: Math.round(Number(field('used_memory') ?? 0) / 1_048_576),
          // Full, it takes no more writes (nothing is evicted: the queues live there), and limits, password confirmations and retries start failing.
          ...(redisNearlyFull(Number(field('used_memory') ?? 0), Number(field('maxmemory') ?? 0)) && {
            warning: `Redis uses ${Math.round((Number(field('used_memory')) / Number(field('maxmemory'))) * 100)}% of the memory it may use (${Math.round(Number(field('maxmemory')) / 1_048_576)} MB)`,
          }),
        };
      });
    case 'worker':
      return timed(async () => {
        const raw = await deps.redis.get(WORKER_HEARTBEAT_KEY);
        if (!raw) return { ok: false, detail: 'No heartbeat from apps/worker' };
        const hb = JSON.parse(raw) as { startedAt: string; rssMb: number; cpuPct: number; version: string };
        return { ok: true, version: hb.version, startedAt: new Date(hb.startedAt), cpuPct: hb.cpuPct, memoryMb: hb.rssMb };
      });
    case 'host-agent':
      return timed(async () => {
        if (!deps.agent.configured) return { ok: false, detail: 'The host agent is not installed' };
        const h = await deps.agent.get<{ ok: boolean; version?: string; startedAt?: string; rssMb?: number }>('/v1/health', 5_000);
        return { ok: true, version: withV(h.version), startedAt: h.startedAt ? new Date(h.startedAt) : undefined, cpuPct: null, memoryMb: h.rssMb ?? null };
      });
  }
}
