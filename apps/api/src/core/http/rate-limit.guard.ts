// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Response } from 'express';
import { Redis } from 'ioredis';
import { ENV, type Env } from '../../config/env.js';
import { RequestContextStore } from '../context/request-context.js';
import { problem } from '../errors/problem.js';
import { REDIS } from '../redis/redis.module.js';

/** Fixed one-minute window per user (or IP when anonymous), counted in Redis — and in this process while Redis cannot. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** The stand-in for Redis: this minute's counts, in memory. Emptied when the minute turns and when it grows too large to be anything but a flood. */
  private readonly here = { window: 0, counts: new Map<string, number>() };

  private countHere(key: string, window: number): number {
    if (this.here.window !== window || this.here.counts.size > 50_000) {
      this.here.window = window;
      this.here.counts.clear();
    }
    const n = (this.here.counts.get(key) ?? 0) + 1;
    this.here.counts.set(key, n);
    return n;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const ctx = RequestContextStore.get();
    const who = ctx?.userId ?? `ip:${ctx?.ipAddress ?? 'unknown'}`;
    const window = Math.floor(Date.now() / 60_000);
    const key = `rl:${who}:${window}`;
    let count: number;
    try {
      [[, count]] = (await this.redis.multi().incr(key).expire(key, 70).exec()) as [[null, number]];
      // exec() answers a failed command with its error instead of throwing (a Redis at its memory limit refuses to count).
      if (typeof count !== 'number') throw new Error('Redis did not count');
    } catch {
      // Redis is away or full: the API keeps answering, and keeps limiting — counted in this process for as long as it lasts.
      count = this.countHere(key, window);
    }
    const limit = this.env.API_RATE_LIMIT_PER_MIN;
    const res = context.switchToHttp().getResponse<Response>();
    res.setHeader('RateLimit-Limit', limit);
    res.setHeader('RateLimit-Remaining', Math.max(0, limit - count));
    if (count > limit) {
      res.setHeader('Retry-After', 60 - (Math.floor(Date.now() / 1000) % 60));
      throw problem(429, 'RATE_LIMITED', 'Too many requests — slow down and try again shortly');
    }
    return true;
  }
}
