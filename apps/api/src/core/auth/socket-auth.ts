// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { Inject, Injectable } from '@nestjs/common';
import type { Auth } from '@servix/auth';
import { fromNodeHeaders } from 'better-auth/node';
import { Redis } from 'ioredis';
import { PrismaService } from '../database/prisma.service.js';
import { REDIS } from '../redis/redis.module.js';
import { PanelAddress } from '../server-settings/panel-address.js';
import { AUTH } from './auth.constants.js';

/** How long a ticket can wait for its WebSocket. */
export const SOCKET_TICKET_SECONDS = 30;

export interface SocketUser {
  id: string;
  name: string;
  sessionId: string;
}

export type SocketWho =
  | { ok: true; user: SocketUser; mobileBearerSession: boolean }
  | { ok: false; status: 401 | 403 };

const key = (ticket: string) => `socket-ticket:${createHash('sha256').update(ticket).digest('hex')}`;
const MOBILE_PREFIX = 'mobile:';

/**
 * Who opens a WebSocket (terminal, container shell, VM console). The panel in a browser is known by its session
 * cookie, taken only from the panel's own addresses: cookies travel with WebSocket upgrades from any site. A phone
 * app has no cookie: it asks for a ticket (POST /api/v1/me/socket-ticket) and opens the socket with
 * `?ticket=…` — good once, for 30 seconds, for the session that asked for it.
 */
@Injectable()
export class SocketAuth {
  constructor(
    private readonly prisma: PrismaService,
    private readonly address: PanelAddress,
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async issue(sessionId: string, mobileBearerSession = false): Promise<{ ticket: string; expiresAt: string }> {
    const ticket = randomBytes(32).toString('base64url');
    const stored = mobileBearerSession ? `${MOBILE_PREFIX}${sessionId}` : sessionId;
    await this.redis.set(key(ticket), stored, 'EX', SOCKET_TICKET_SECONDS);
    return { ticket, expiresAt: new Date(Date.now() + SOCKET_TICKET_SECONDS * 1000).toISOString() };
  }

  async who(req: IncomingMessage): Promise<SocketWho> {
    const ticket = new URL(req.url ?? '/', 'http://api').searchParams.get('ticket');
    if (ticket !== null) return this.redeem(ticket);

    if (!this.address.origins().includes(req.headers.origin ?? '')) return { ok: false, status: 403 };
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) return { ok: false, status: 401 };
    return { ok: true, mobileBearerSession: false, user: { id: session.user.id, name: session.user.name, sessionId: session.session.id } };
  }

  /** Used up as it is read, whether the socket then opens or not. */
  private async redeem(ticket: string): Promise<SocketWho> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(ticket)) return { ok: false, status: 401 };
    // GET then DEL in one step (GETDEL needs Redis 6.2; some servers have older).
    const [[, raw] = []] = ((await this.redis.multi().get(key(ticket)).del(key(ticket)).exec()) ?? []) as [unknown, string | null][];
    if (!raw) return { ok: false, status: 401 };
    const mobileBearerSession = raw.startsWith(MOBILE_PREFIX);
    const sessionId = mobileBearerSession ? raw.slice(MOBILE_PREFIX.length) : raw;
    // The session may have ended (signed out) since the ticket was made.
    const session = await this.prisma.session.findUnique({ where: { id: sessionId }, select: { expiresAt: true, user: { select: { id: true, name: true } } } });
    if (!session || session.expiresAt < new Date()) return { ok: false, status: 401 };
    return { ok: true, mobileBearerSession, user: { id: session.user.id, name: session.user.name, sessionId } };
  }
}
