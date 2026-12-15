// Author: RAUSHAN KUMAR CHAUDHARY
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { can } from '@servix/permissions';
import { WebSocket, WebSocketServer } from 'ws';
import { ENV, type Env } from '../../../config/env.js';
import { SocketAuth } from '../../../core/auth/socket-auth.js';
import { StepUpService } from '../../../core/auth/step-up.js';
import { RequestContextStore } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';

const PATH = '/api/v1/server/docker/containers/shell';
const REF = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const USER = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,31}(:[A-Za-z0-9_][A-Za-z0-9_.-]{0,31})?$/;

/**
 * WebSocket /api/v1/server/docker/containers/shell?id=<container> — an
 * interactive shell inside a container, relayed to the host agent. Same checks
 * as running a command there: session (its cookie from an allowed Origin, or an
 * app's ticket), membership, server:manage in the host-owner organization, and a
 * recent password step-up (POST /server/docker/containers/shell asks for it
 * before the socket opens).
 */
@Injectable()
export class ContainerShellGateway implements OnApplicationBootstrap {
  private readonly log = new Logger('ContainerShell');
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  constructor(
    private readonly adapter: HttpAdapterHost,
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
    private readonly stepUp: StepUpService,
    private readonly sockets: SocketAuth,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap() {
    this.adapter.httpAdapter.getHttpServer().on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      if (!(req.url ?? '').startsWith(PATH)) return;
      void this.open(req, socket, head).catch((e: unknown) => {
        this.log.warn(`shell refused: ${e instanceof Error ? e.message : String(e)}`);
        this.reject(socket, 500, 'Shell failed');
      });
    });
  }

  private reject(socket: Duplex, status: number, message: string) {
    if (socket.writable) socket.end(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    else socket.destroy();
  }

  private async open(req: IncomingMessage, socket: Duplex, head: Buffer) {
    // The panel's session cookie from one of its own addresses, or a phone app's ticket (core/auth/socket-auth.ts).
    const who = await this.sockets.who(req);
    if (!who.ok) return this.reject(socket, who.status, who.status === 401 ? 'Unauthorized' : 'Forbidden');
    const member = await this.prisma.member.findFirst({
      where: { userId: who.user.id },
      orderBy: { createdAt: 'asc' },
      include: { organization: { select: { hostOwner: true } } },
    });
    if (!member || !can(member.role, 'server:manage', { hostOwner: member.organization.hostOwner })) return this.reject(socket, 403, 'Forbidden');

    if (!who.mobileBearerSession && !(await this.stepUp.until(who.user.sessionId))) return this.reject(socket, 403, 'Forbidden');

    const url = new URL(req.url ?? '/', 'http://api');
    const id = url.searchParams.get('id') ?? '';
    const user = url.searchParams.get('user') ?? '';
    if (!REF.test(id) || (user && !USER.test(user))) return this.reject(socket, 400, 'Bad Request');
    const size = (k: string, min: number, max: number, d: number) => String(Math.min(max, Math.max(min, Number(url.searchParams.get(k)) || d)));

    const query = new URLSearchParams({ id, cols: size('cols', 20, 400, 100), rows: size('rows', 5, 200, 30), ...(user ? { user } : {}) });
    const upstream = new WebSocket(`ws+unix://${this.env.HOST_AGENT_SOCKET}:/v1/docker/container/shell?${query}`, {
      headers: { authorization: `Bearer ${this.env.HOST_AGENT_TOKEN}` },
    });
    upstream.once('error', () => this.reject(socket, 502, 'Bad Gateway'));
    upstream.once('open', () => {
      this.wss.handleUpgrade(req, socket, head, (client) => {
        RequestContextStore.run({ requestId: 'container-shell', userId: member.userId, organizationId: member.organizationId }, () =>
          this.bus.emit('server.action', {
            orgId: member.organizationId,
            actor: { type: 'user', id: member.userId, name: who.user.name },
            action: 'container.shell_opened',
            target: url.searchParams.get('name')?.slice(0, 128) || id.slice(0, 12),
          }),
        );
        // Output is binary; the exit code and errors are JSON text frames.
        upstream.on('message', (data, binary) => client.readyState === client.OPEN && client.send(data, { binary }));
        client.on('message', (data) => upstream.readyState === upstream.OPEN && upstream.send(data.toString()));
        upstream.on('close', () => client.close());
        client.on('close', () => upstream.close());
        upstream.on('error', () => client.close());
        client.on('error', () => upstream.close());
      });
    });
  }
}
