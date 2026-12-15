// Author: RAUSHAN KUMAR CHAUDHARY
import type { Redis } from 'ioredis';

/** Rolling 30-day availability per service, from the monitor's once-a-minute checks. */
const key = (service: string, day: string) => `uptime:${service}:${day}`;
const day = (d: Date) => d.toISOString().slice(0, 10);

export async function recordCheck(redis: Redis, service: string, ok: boolean, now = new Date()): Promise<void> {
  const k = key(service, day(now));
  await redis.multi().hincrby(k, 'total', 1).hincrby(k, 'ok', ok ? 1 : 0).expire(k, 60 * 60 * 24 * 31).exec();
}

export async function availabilityPct(redis: Redis, service: string, now = new Date()): Promise<number | null> {
  const pipe = redis.pipeline();
  for (let i = 0; i < 30; i++) pipe.hgetall(key(service, day(new Date(now.getTime() - i * 86_400_000))));
  const rows = ((await pipe.exec()) ?? []).map(([, v]) => (v ?? {}) as Record<string, string>);
  const total = rows.reduce((a, r) => a + Number(r.total ?? 0), 0);
  const ok = rows.reduce((a, r) => a + Number(r.ok ?? 0), 0);
  return total ? Math.round((ok / total) * 1000) / 10 : null;
}

/** Carries a service's 30-day history over to its new name. */
export async function renameHistory(redis: Redis, from: string, to: string, now = new Date()): Promise<void> {
  for (let i = 0; i <= 31; i++) {
    const d = day(new Date(now.getTime() - i * 86_400_000));
    if (await redis.exists(key(from, d))) await redis.rename(key(from, d), key(to, d));
  }
}
