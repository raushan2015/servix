// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Redis } from 'ioredis';
import { from, of, switchMap, tap, catchError, throwError, type Observable } from 'rxjs';
import { RequestContextStore } from '../context/request-context.js';
import { problem } from '../errors/problem.js';
import { REDIS } from '../redis/redis.module.js';

const TTL = 24 * 3600;
const PENDING = '__pending__';
const SECRET_GIVEN = '__secret_given__';
const carriesSecret = (body: unknown) => !!body && typeof body === 'object' && ('secret' in body || 'password' in body);

/**
 * `Idempotency-Key` on POST: the first request runs; retries with the same key
 * get the stored response instead of creating duplicates.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const header = req.header('idempotency-key');
    const ctx = RequestContextStore.get();
    if (req.method !== 'POST' || !header || !ctx?.userId) return next.handle();
    if (header.length > 128) throw problem(400, 'IDEMPOTENCY_KEY_INVALID', 'Idempotency-Key is too long');

    const key = `idem:${ctx.organizationId}:${ctx.userId}:${req.path}:${header}`;
    return from(this.redis.set(key, PENDING, 'EX', TTL, 'NX')).pipe(
      switchMap((acquired) => {
        if (acquired) {
          return next.handle().pipe(
            // An answer that carries a secret shown once (a new API key, a person's first password) is not kept: a retry is told so instead.
            tap((body) => void (carriesSecret(body) ? this.redis.set(key, SECRET_GIVEN, 'EX', TTL) : this.redis.set(key, JSON.stringify({ status: res.statusCode, body }), 'EX', TTL))),
            catchError((err) => {
              void this.redis.del(key);
              return throwError(() => err);
            }),
          );
        }
        return from(this.redis.get(key)).pipe(
          switchMap((stored) => {
            if (!stored || stored === PENDING) {
              throw problem(409, 'IDEMPOTENCY_IN_PROGRESS', 'A request with this Idempotency-Key is still running');
            }
            if (stored === SECRET_GIVEN) throw problem(409, 'IDEMPOTENCY_SECRET_GIVEN', 'This request was already answered, and its answer held a secret that is shown only once.');
            const { status, body } = JSON.parse(stored) as { status: number; body: unknown };
            res.status(status).setHeader('Idempotent-Replayed', 'true');
            return of(body);
          }),
        );
      }),
    );
  }
}
