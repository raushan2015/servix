// Author: RAUSHAN KUMAR CHAUDHARY
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { cliTool } from '@servix/ai';
import { can } from '@servix/permissions';
import { WebSocket, WebSocketServer } from 'ws';
import { ENV, type Env } from '../../../config/env.js';
import { SocketAuth } from '../../../core/auth/socket-auth.js';
import { RequestContextStore } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { AgentTools } from '../shared/agent-tools.js';

const PATH = '/api/v1/ai-agents/terminal';

/**
 * WebSocket /api/v1/ai-agents/terminal?mode=login&tool=claude-code (the agent's own sign-in), mode=tool (the
 * agent itself) or mode=shell (a shell with every agent on its PATH) — a terminal on the server, as root,
 * relayed to the host agent. Same checks as any request: session (its cookie from an allowed Origin, or an app's
 * ticket), membership, server:manage.
 */
@Injectable()
export class TerminalGateway implements OnApplicationBootstrap {
  private readonly log = new Logger('Terminal');
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  constructor(
    private readonly adapter: HttpAdapterHost,
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
    private readonly tools: AgentTools,
    private readonly sockets: SocketAuth,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap() {
    this.adapter.httpAdapter.getHttpServer().on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      if (!(req.url ?? '').startsWith(PATH)) return;
      void this.open(req, socket, head).catch((e: unknown) => {
        this.log.warn(`terminal refused: ${e instanceof Error ? e.message : String(e)}`);
        this.reject(socket, 500, 'Terminal failed');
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
    if (!who.ok) return this.reject(socket, who.status, who.status === 401 ? 'Unauthorized' : 'Forbidden origin');
    const member = await this.prisma.member.findFirst({
      where: { userId: who.user.id },
      orderBy: { createdAt: 'asc' },
      include: { organization: { select: { hostOwner: true } } },
    });
    if (!member || !can(member.role, 'server:manage', { hostOwner: member.organization.hostOwner })) return this.reject(socket, 403, 'Forbidden');

    const url = new URL(req.url ?? '/', 'http://api');
    const asked = url.searchParams.get('mode');
    const mode = asked === 'shell' || asked === 'tool' || asked === 'tmux' ? asked : 'login';
    const tool = url.searchParams.get('tool');
    // mode=tmux&session=<name>: attach to that tmux session on the server (made when there is none of that name).
    const tmux = url.searchParams.get('session') ?? '';
    if (mode === 'tmux' ? !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,39}$/.test(tmux) : mode !== 'shell' && !(tool && cliTool(tool))) return this.reject(socket, 400, 'Bad Request');
    const size = (k: string, min: number, max: number, d: number) => String(Math.min(max, Math.max(min, Number(url.searchParams.get(k)) || d)));

    const upstreamQuery = new URLSearchParams({
      mode,
      ...(mode === 'tmux' ? { session: tmux } : mode !== 'shell' ? { tool: tool! } : {}),
      cols: size('cols', 20, 400, 100),
      rows: size('rows', 5, 200, 30),
    });
    const upstream = new WebSocket(`ws+unix://${this.env.HOST_AGENT_SOCKET}:/v1/runtime/terminal?${upstreamQuery}`, {
      headers: { authorization: `Bearer ${this.env.HOST_AGENT_TOKEN}` },
    });
    upstream.once('error', () => this.reject(socket, 502, 'Bad Gateway'));
    upstream.once('open', () => {
      this.wss.handleUpgrade(req, socket, head, (client) => {
        RequestContextStore.run({ requestId: 'terminal', userId: member.userId, organizationId: member.organizationId }, () =>
          this.bus.emit('ai_agent.terminal_opened', { orgId: member.organizationId, actor: { type: 'user', id: member.userId, name: who.user.name }, mode, tool: mode === 'shell' || mode === 'tmux' ? null : tool }),
        );
        const openedAt = Date.now();
        let typedBytes = 0;
        upstream.on('message', (data, binary) => client.readyState === client.OPEN && client.send(data, { binary }));
        client.on('message', (data) => {
          const frame = data.toString();
          typedBytes += frame.length;
          if (upstream.readyState === upstream.OPEN) upstream.send(frame);
        });
        // A sign-in may have happened in there: the agents are asked again.
        upstream.on('close', () => (this.tools.forget(), client.close()));
        client.on('close', () => upstream.close());
        // Its end is written down like its start: for how long a root terminal was open, and that something was typed. Not what — passwords are typed there.
        client.once('close', () =>
          RequestContextStore.run({ requestId: 'terminal', userId: member.userId, organizationId: member.organizationId }, () =>
            this.bus.emit('ai_agent.terminal_closed', { orgId: member.organizationId, actor: { type: 'user', id: member.userId, name: who.user.name }, mode, tool: mode === 'shell' || mode === 'tmux' ? null : tool, seconds: Math.round((Date.now() - openedAt) / 1000), typedBytes }),
          ),
        );
        upstream.on('error', () => client.close());
      });
    });
  }
}
