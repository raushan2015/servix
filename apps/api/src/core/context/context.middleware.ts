// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { RequestContextStore } from './request-context.js';

const VALID_ID = /^[A-Za-z0-9._-]{8,128}$/;

/** Starts the request context and assigns the request id (also used by pino-http). */
export function contextMiddleware(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header('x-request-id');
  const requestId = incoming && VALID_ID.test(incoming) ? incoming : randomUUID();
  (req as Request & { id: string }).id = requestId;
  res.setHeader('x-request-id', requestId);
  RequestContextStore.run({ requestId, ipAddress: req.ip ?? null }, next);
}
