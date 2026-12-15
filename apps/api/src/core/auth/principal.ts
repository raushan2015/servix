// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import type { Auth } from '@servix/auth';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import type { PrismaService } from '../database/prisma.service.js';
import { problem } from '../errors/problem.js';
import { API_KEY_PREFIX } from './auth.constants.js';

export interface Principal {
  userId: string;
  sessionId: string;
  userName: string;
  email: string;
  readOnlyKey?: boolean;
  mobileBearerSession?: boolean;
}

/**
 * Who sent the request: an `Authorization: Bearer tsk_…` API key, else the session cookie / mobile Bearer session token.
 * Null when neither is there; an invalid or expired key throws 401.
 */
export async function resolvePrincipal(req: Request, auth: Auth, prisma: PrismaService): Promise<Principal | null> {
  return (await fromApiKey(req, prisma)) ?? (await fromSession(req, auth));
}

async function fromSession(req: Request, auth: Auth): Promise<Principal | null> {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) return null;
  const authHeader = req.header('authorization') ?? '';
  const mobileBearerSession = authHeader.startsWith('Bearer ') && !authHeader.startsWith(`Bearer ${API_KEY_PREFIX}`);
  return {
    userId: session.user.id,
    sessionId: session.session.id,
    userName: session.user.name,
    email: session.user.email,
    ...(mobileBearerSession ? { mobileBearerSession: true } : {}),
  };
}

async function fromApiKey(req: Request, prisma: PrismaService): Promise<Principal | null> {
  const header = req.header('authorization');
  if (!header?.startsWith(`Bearer ${API_KEY_PREFIX}`)) return null;
  const hash = createHash('sha256').update(header.slice('Bearer '.length)).digest('hex');
  const key = await prisma.apiKey.findUnique({ where: { hash }, include: { user: true } });
  if (!key || (key.expiresAt && key.expiresAt < new Date())) {
    throw problem(401, 'INVALID_API_KEY', 'The API key is invalid or expired');
  }
  if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > 60_000) {
    void prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
  }
  return { userId: key.user.id, sessionId: `key:${key.id}`, userName: key.user.name, email: key.user.email, readOnlyKey: key.scope !== 'full' };
}
