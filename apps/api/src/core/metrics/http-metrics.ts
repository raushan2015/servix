// Author: RAUSHAN KUMAR CHAUDHARY
import type { NextFunction, Request, Response } from 'express';
import { RequestContextStore } from '../context/request-context.js';
import type { Redis } from 'ioredis';
import type { RequestLogLine } from '@servix/types';

/**
 * Per-hour request counters + the last 50 requests, kept in Redis for the
 * Systems inspector (Requests 24h, Avg. Latency, Error Rate, Logs). Platform
 * level, not per organization. Paths are logged without query strings.
 */
const HOUR_KEY = (d: Date) => `metrics:http:${d.toISOString().slice(0, 13)}`;
const LOG_KEY = 'metrics:http:recent';
/** A share link's token is the key to the file: it is not written into logs or the list of recent requests. */
export const withoutShareToken = (url: string) => url.replace(/(\/public\/files\/)[A-Za-z0-9_-]+/, '$1…');

export function httpMetricsMiddleware(redis: Redis, sample?: (path: string, status: number, ms: number) => void) {
  return (req: Request, res: Response, next: NextFunction) => {
    const context = RequestContextStore.get();
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      const key = HOUR_KEY(new Date());
      const line: RequestLogLine = { at: new Date().toISOString(), method: req.method, path: withoutShareToken(req.originalUrl.split('?')[0]!).slice(0, 120), status: res.statusCode, ms: Math.round(ms) };
      // Only local, signed-in control reads. Exclude streams, ingress, peer
      // traffic, transfers and administrative operations with variable duration.
      if (context?.userId && !context.delegatedFromPeerId && req.method === 'GET' &&
          (res.statusCode === 200 || res.statusCode >= 500) &&
          /^\/api\/v1\/compute\/(services|workloads|batches|scheduler|policy)$/.test(line.path)) {
        sample?.(line.path, line.status, ms);
      }
      void redis
        .multi()
        .hincrby(key, 'count', 1)
        .hincrbyfloat(key, 'ms', ms)
        .hincrby(key, 'errors', res.statusCode >= 500 ? 1 : 0)
        .expire(key, 60 * 60 * 26)
        .lpush(LOG_KEY, JSON.stringify(line))
        .ltrim(LOG_KEY, 0, 49)
        .exec()
        .catch(() => undefined);
    });
    next();
  };
}

export interface HttpStats {
  requests: number;
  avgLatencyMs: number | null;
  errorRatePct: number | null;
  byHour: number[];
}

export async function readHttpStats(redis: Redis, now = new Date()): Promise<HttpStats> {
  const hours = Array.from({ length: 24 }, (_, i) => new Date(now.getTime() - (23 - i) * 3_600_000));
  const pipe = redis.pipeline();
  for (const h of hours) pipe.hgetall(HOUR_KEY(h));
  const rows = ((await pipe.exec()) ?? []).map(([, v]) => (v ?? {}) as Record<string, string>);
  const byHour = rows.map((r) => Number(r.count ?? 0));
  const requests = byHour.reduce((a, b) => a + b, 0);
  const ms = rows.reduce((a, r) => a + Number(r.ms ?? 0), 0);
  const errors = rows.reduce((a, r) => a + Number(r.errors ?? 0), 0);
  return {
    requests,
    avgLatencyMs: requests ? Math.round(ms / requests) : null,
    errorRatePct: requests ? Math.round((errors / requests) * 1000) / 10 : null,
    byHour,
  };
}

export async function readRecentRequests(redis: Redis): Promise<RequestLogLine[]> {
  return (await redis.lrange(LOG_KEY, 0, 49)).map((l) => JSON.parse(l) as RequestLogLine);
}
