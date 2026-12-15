// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Redis } from 'ioredis';
import { RequestContextStore } from '../context/request-context.js';
import { problem } from '../errors/problem.js';
import { REDIS } from '../redis/redis.module.js';

export const STEP_UP = 'requireStepUp';
export const STEP_UP_SECONDS = 3 * 60 * 60;

/**
 * Route needs a recent password confirmation (POST /me/step-up) — used for
 * destructive or high-power host actions (delete, deploy, run commands).
 * The confirmation belongs to the session it was made in: another browser or
 * API key of the same user has to confirm on its own.
 */
export const RequireStepUp = () => SetMetadata(STEP_UP, true);

const key = (sessionId: string) => `stepup:${sessionId}`;

@Injectable()
export class StepUpService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async grant(sessionId: string): Promise<Date> {
    await this.redis.set(key(sessionId), '1', 'EX', STEP_UP_SECONDS);
    return new Date(Date.now() + STEP_UP_SECONDS * 1000);
  }

  async until(sessionId: string | undefined): Promise<Date | null> {
    const ctx = RequestContextStore.get();
    if (ctx?.remoteStepUpUntil && ctx.remoteStepUpUntil > new Date()) {
      return ctx.remoteStepUpUntil;
    }
    if (ctx?.mobileBearerSession) {
      return new Date(Date.now() + STEP_UP_SECONDS * 1000);
    }
    if (!sessionId) return null;
    const ttl = await this.redis.ttl(key(sessionId));
    return ttl > 0 ? new Date(Date.now() + ttl * 1000) : null;
  }

  /** At most 5 wrong passwords per 10 minutes. */
  async countFailure(userId: string): Promise<number> {
    const k = `stepup:fail:${userId}`;
    const n = await this.redis.incr(k);
    if (n === 1) await this.redis.expire(k, 600);
    return n;
  }

  async failures(userId: string): Promise<number> {
    return Number((await this.redis.get(`stepup:fail:${userId}`)) ?? 0);
  }
}

@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly stepUp: StepUpService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.reflector.getAllAndOverride<boolean>(STEP_UP, [context.getHandler(), context.getClass()])) return true;
    const ctx = RequestContextStore.get();
    if (ctx?.remoteStepUpUntil && ctx.remoteStepUpUntil > new Date()) return true;
    if (ctx?.mobileBearerSession) return true;
    if (!(await this.stepUp.until(ctx?.sessionId))) {
      throw problem(403, 'STEP_UP_REQUIRED', 'Confirm your password to continue');
    }
    return true;
  }
}
