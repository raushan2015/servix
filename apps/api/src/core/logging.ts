// Author: RAUSHAN KUMAR CHAUDHARY
import type { IncomingMessage } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { Env } from '../config/env.js';
import { RequestContextStore } from './context/request-context.js';
import { withoutShareToken } from './metrics/http-metrics.js';

/** Structured JSON logs; pretty in development. Never logs bodies, cookies or auth headers. */
export function loggerParams(env: Env): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      genReqId: (req: IncomingMessage) => (req as IncomingMessage & { id?: string }).id ?? 'unknown',
      customProps: () => {
        const ctx = RequestContextStore.get();
        return { userId: ctx?.userId, orgId: ctx?.organizationId };
      },
      redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
      autoLogging: { ignore: (req) => req.url?.startsWith('/api/v1/health') ?? false },
      serializers: {
        req: (req: { id: string; method: string; url: string }) => ({ id: req.id, method: req.method, url: withoutShareToken(req.url) }),
      },
      transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
    },
  };
}
