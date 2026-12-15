// Author: RAUSHAN KUMAR CHAUDHARY
import { Redis } from 'ioredis';

/** Key read by the API's SystemsMonitor ("Worker" row on the Systems page). */
const KEY = 'heartbeat:worker';
const EVERY_MS = 15_000;

/** Publishes liveness + process stats every 15 s; the key expires if the worker dies. */
export function startHeartbeat(url: string): () => void {
  const redis = new Redis(url, { maxRetriesPerRequest: 1 });
  const startedAt = new Date(Date.now() - process.uptime() * 1000).toISOString();
  let last = { usage: process.cpuUsage(), at: performance.now() };
  const beat = () => {
    const usage = process.cpuUsage();
    const at = performance.now();
    const cpuPct = ((usage.user - last.usage.user + usage.system - last.usage.system) / 1000 / (at - last.at)) * 100;
    last = { usage, at };
    const body = { startedAt, rssMb: Math.round(process.memoryUsage().rss / 1_048_576), cpuPct: Math.round(cpuPct * 10) / 10, version: process.env.APP_VERSION ?? 'dev' };
    void redis.set(KEY, JSON.stringify(body), 'PX', EVERY_MS * 3).catch(() => undefined);
  };
  beat();
  const timer = setInterval(beat, EVERY_MS);
  return () => {
    clearInterval(timer);
    void redis
      .del(KEY)
      .catch(() => undefined)
      .finally(() => redis.disconnect());
  };
}
