// Author: RAUSHAN KUMAR CHAUDHARY
import { Global, Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV, type Env } from '../../config/env.js';

export const REDIS = Symbol('REDIS');

@Injectable()
class RedisLifecycle implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  async onModuleDestroy() {
    await this.redis.quit().catch(() => undefined);
  }
}

/** Cache, locks, rate limits, idempotency, pub/sub publishing. */
@Injectable()
export class CacheService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  private key(orgId: string, key: string) {
    return `cache:org:${orgId}:${key}`;
  }

  /** Cache-aside, tagged by organization so any domain event can drop the org's entries. */
  async getOrSet<T>(orgId: string, key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    const k = this.key(orgId, key);
    const hit = await this.redis.get(k).catch(() => null);
    if (hit) return JSON.parse(hit) as T;
    const value = await load();
    await this.redis
      .multi()
      .set(k, JSON.stringify(value), 'EX', ttlSeconds)
      .sadd(`cache:org:${orgId}:keys`, k)
      .expire(`cache:org:${orgId}:keys`, 3600)
      .exec()
      .catch(() => undefined);
    return value;
  }

  async invalidateOrg(orgId: string): Promise<void> {
    const tag = `cache:org:${orgId}:keys`;
    const keys = await this.redis.smembers(tag);
    if (keys.length) await this.redis.del(...keys, tag);
  }
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ENV],
      useFactory: (env: Env) => new Redis(env.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 2 }),
    },
    RedisLifecycle,
    CacheService,
  ],
  exports: [REDIS, CacheService],
})
export class RedisModule {}
