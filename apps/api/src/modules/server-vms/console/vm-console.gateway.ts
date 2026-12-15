// Author: RAUSHAN KUMAR CHAUDHARY
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { can } from '@servix/permissions';
import { WebSocket, WebSocketServer } from 'ws';
import { ENV, type Env } from '../../../config/env.js';
import { SocketAuth } from '../../../core/auth/socket-auth.js';
import { RequestContextStore } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';

const PATH = '/api/v1/server/vms/console';
const NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/;

/**
 * WebSocket /api/v1/server/vms/console?name=<vm> — the VM's screen, keyboard
 * and mouse (VNC) for the browser's noVNC, relayed to the host agent as binary
 * frames. Same checks as any request that changes the server: session (its
 * cookie from an allowed Origin, or an app's ticket), membership, server:manage
 * in the host-owner organization.
 */
@Injectable()
export class VmConsoleGateway implements OnApplicationBootstrap {
  private readonly log = new Logger('VmConsole');
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

  constructor(
    private readonly adapter: HttpAdapterHost,
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
    private readonly sockets: SocketAuth,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap() {
    this.adapter.httpAdapter.getHttpServer().on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      if (!(req.url ?? '').startsWith(PATH)) return;
      void this.open(req, socket, head).catch((e: unknown) => {
        this.log.warn(`console refused: ${e instanceof Error ? e.message : String(e)}`);
        this.reject(socket, 500, 'Console failed');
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

    const name = new URL(req.url ?? '/', 'http://api').searchParams.get('name') ?? '';
    if (!NAME.test(name)) return this.reject(socket, 400, 'Bad Request');

    const upstream = new WebSocket(`ws+unix://${this.env.HOST_AGENT_SOCKET}:/v1/vms/console?${new URLSearchParams({ name })}`, {
      headers: { authorization: `Bearer ${this.env.HOST_AGENT_TOKEN}` },
    });
    upstream.binaryType = 'nodebuffer';
    upstream.once('error', () => this.reject(socket, 502, 'Bad Gateway'));
    upstream.once('open', () => {
      this.wss.handleUpgrade(req, socket, head, (client) => {
        RequestContextStore.run({ requestId: 'vm-console', userId: member.userId, organizationId: member.organizationId }, () =>
          this.bus.emit('server.action', {
            orgId: member.organizationId,
            actor: { type: 'user', id: member.userId, name: who.user.name },
            action: 'vm.console_opened',
            target: name,
          }),
        );
        upstream.on('message', (data) => client.readyState === client.OPEN && client.send(data, { binary: true }));
        client.on('message', (data) => upstream.readyState === upstream.OPEN && upstream.send(data, { binary: true }));
        // The agent explains itself in the close reason ("Start it first"); pass it on.
        upstream.on('close', (code, reason) => client.close(code >= 4000 ? code : 1000, reason.toString().slice(0, 120)));
        client.on('close', () => upstream.close());
        upstream.on('error', () => client.close());
        client.on('error', () => upstream.close());
      });
    });
  }
}
