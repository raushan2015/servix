// Author: RAUSHAN KUMAR CHAUDHARY
import type { IncomingMessage } from 'node:http';
import net from 'node:net';
import type { Duplex } from 'node:stream';
import tls from 'node:tls';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { can, opens } from '@servix/permissions';
import { Redis } from 'ioredis';
import { WebSocket, WebSocketServer } from 'ws';
import { ENV, type Env } from '../../../config/env.js';
import { SocketAuth } from '../../../core/auth/socket-auth.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import {
  originStreamTicketKey,
  type OriginStreamTicketPayload,
} from '../commands/create-stream-ticket.command.js';
import {
  destStreamTokenKey,
  type DestStreamTokenPayload,
} from '../commands/handle-peer-stream-issue.command.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { PeerAuthGuard } from '../shared/peer-auth.guard.js';
import { PeerClientService } from '../shared/peer-client.service.js';
import { PeerStreamRegistryService } from './peer-stream-registry.service.js';
import { deriveStreamSessionKey, openStreamFrame, sealStreamFrame } from './stream-cipher.js';
import {
  MAX_STREAMS_PER_PEER,
  buildHostAgentStreamPath,
  resolveAndValidateStreamRequest,
} from './stream-spec.js';

const ORIGIN_WS_RE = /^\/api\/v1\/connect\/peers\/([^/]+)\/ws(?:\?|$)/;
const PEER_WS_PATH = '/api/v1/connect/peer/stream/ws';
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const HIGH_WATER_BYTES = 512 * 1024;
const HARD_BUFFER_BYTES = 4 * 1024 * 1024;

function clampSize(raw: string | null, min: number, max: number, def: number): string {
  return String(Math.min(max, Math.max(min, Number(raw) || def)));
}

function toBuffer(data: unknown): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (Array.isArray(data)) return Buffer.concat(data.map((d) => toBuffer(d)));
  return Buffer.from(String(data), 'utf8');
}

@Injectable()
export class ConnectStreamGateway implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('ConnectStreamGateway');
  private readonly originWss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });
  private readonly peerWss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });
  private readonly activeCleanups = new Set<() => void>();

  constructor(
    private readonly adapter: HttpAdapterHost,
    private readonly prisma: PrismaService,
    private readonly sockets: SocketAuth,
    private readonly peerAuth: PeerAuthGuard,
    private readonly peerClient: PeerClientService,
    private readonly identityService: ConnectIdentityService,
    private readonly streamRegistry: PeerStreamRegistryService,
    private readonly recorder: ConnectEventRecorder,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    const httpServer = this.adapter.httpAdapter.getHttpServer();
    httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const urlPath = (req.url ?? '').split('?')[0] ?? '';
      if (urlPath === PEER_WS_PATH) {
        void this.handleDestinationPeerUpgrade(req, socket, head).catch((err: unknown) => {
          this.log.warn(`peer stream upgrade rejected: ${err instanceof Error ? err.message : String(err)}`);
          this.reject(socket, 403, 'Peer Stream Forbidden');
        });
        return;
      }
      const m = (req.url ?? '').match(ORIGIN_WS_RE);
      if (m) {
        void this.handleOriginClientUpgrade(decodeURIComponent(m[1]!), req, socket, head).catch((err: unknown) => {
          this.log.warn(`origin stream upgrade rejected: ${err instanceof Error ? err.message : String(err)}`);
          this.reject(socket, 403, 'Stream Forbidden');
        });
      }
    });
  }

  onModuleDestroy(): void {
    for (const close of this.activeCleanups) close();
    this.activeCleanups.clear();
  }

  private reject(socket: Duplex, status: number, message: string): void {
    if (socket.writable) {
      socket.end(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    } else {
      socket.destroy();
    }
  }

  private async redeemRedisJson<T>(key: string): Promise<T | null> {
    const res = await this.redis.multi().get(key).del(key).exec();
    const raw = (res?.[0]?.[1] as string | null | undefined) ?? null;
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private async handleOriginClientUpgrade(
    peerId: string,
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): Promise<void> {
    const who = await this.sockets.who(req);
    if (!who.ok) return this.reject(socket, who.status, who.status === 401 ? 'Unauthorized' : 'Forbidden');

    const url = new URL(req.url ?? '/', 'http://api');
    const streamTicket = url.searchParams.get('streamTicket') ?? '';
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(streamTicket)) {
      return this.reject(socket, 401, 'Missing stream ticket');
    }

    const ticket = await this.redeemRedisJson<OriginStreamTicketPayload>(originStreamTicketKey(streamTicket));
    if (!ticket || ticket.userId !== who.user.id || ticket.peerId !== peerId) {
      return this.reject(socket, 401, 'Invalid or expired stream ticket');
    }

    const peer = await this.prisma.connectPeer.findFirst({
      where: { id: peerId, organizationId: ticket.orgId },
    });
    if (!peer || peer.trustStatus !== 'trusted' || !peer.outboundPermissions.includes(ticket.scope)) {
      return this.reject(socket, 403, 'Peer trust or required scope no longer valid');
    }
    if (this.streamRegistry.countForPeer(peer.id) >= MAX_STREAMS_PER_PEER) {
      return this.reject(socket, 429, 'Concurrent stream limit reached');
    }

    const cols = clampSize(url.searchParams.get('cols'), 20, 400, 100);
    const rows = clampSize(url.searchParams.get('rows'), 5, 200, 30);
    const identity = await this.identityService.ensureIdentity(ticket.orgId);

    const peerQuery = new URLSearchParams({ sessionId: ticket.sessionId, cols, rows }).toString();
    const peerPath = `${PEER_WS_PATH}?${peerQuery}`;
    const prepared = await this.peerClient.prepareSignedPeerStreamRequest({
      identity,
      peer,
      method: 'GET',
      path: PEER_WS_PATH,
    });

    const peerWs = await this.dialPinnedPeerWs(prepared.targets, peerPath, {
      ...prepared.headers,
      'x-servix-stream-token': ticket.streamToken,
    }).catch(() => null);
    if (!peerWs) {
      return this.reject(socket, 502, 'Could not connect encrypted stream to remote server');
    }

    const sessionKey = deriveStreamSessionKey(prepared.peerSecret, ticket.sessionId, ticket.streamToken);

    this.originWss.handleUpgrade(req, socket, head, (clientWs) => {
      clientWs.binaryType = 'nodebuffer';
      peerWs.binaryType = 'nodebuffer';
      const openedAt = Date.now();
      let seqOut = 0;
      let seqIn = 0;
      let closed = false;
      let idleTimer: NodeJS.Timeout | null = null;

      const teardown = (code = 1000, reason = 'Stream ended') => {
        if (closed) return;
        closed = true;
        if (idleTimer) clearTimeout(idleTimer);
        sessionKey.fill(0);
        this.streamRegistry.unregister(ticket.sessionId);
        this.activeCleanups.delete(closeNow);
        if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
          clientWs.close(code >= 1000 ? code : 1000, reason.slice(0, 120));
        }
        if (peerWs.readyState === WebSocket.OPEN || peerWs.readyState === WebSocket.CONNECTING) {
          peerWs.close(code >= 1000 ? code : 1000, reason.slice(0, 120));
        }
        void this.recorder
          .record({
            orgId: ticket.orgId,
            peerId: peer.id,
            peerInstallationId: peer.peerInstallationId,
            peerName: peer.displayName,
            kind: 'stream_closed',
            detail: `Closed remote ${ticket.streamType} session (${Math.round((Date.now() - openedAt) / 1000)}s)`,
            actorUserId: ticket.userId,
            correlationId: ticket.sessionId,
            eventName: 'connect.stream_closed',
            eventPayload: {
              sessionId: ticket.sessionId,
              streamType: ticket.streamType,
              peerId: peer.id,
              peerInstallationId: peer.peerInstallationId,
              seconds: Math.max(0, Math.round((Date.now() - openedAt) / 1000)),
            },
          })
          .catch(() => undefined);
      };
      const closeNow = () => teardown(1001, 'Server shutting down');
      this.activeCleanups.add(closeNow);

      const bumpIdle = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => teardown(4008, 'Stream idle timeout'), IDLE_TIMEOUT_MS);
        idleTimer.unref();
      };
      bumpIdle();

      this.streamRegistry.register({
        sessionId: ticket.sessionId,
        peerId: peer.id,
        scope: ticket.scope,
        streamType: ticket.streamType,
        close: (code, reason) => teardown(code ?? 4003, reason ?? 'Stream terminated'),
      });

      void this.recorder
        .record({
          orgId: ticket.orgId,
          peerId: peer.id,
          peerInstallationId: peer.peerInstallationId,
          peerName: peer.displayName,
          kind: 'stream_opened',
          detail: `Opened remote ${ticket.streamType} session`,
          actorUserId: ticket.userId,
          correlationId: ticket.sessionId,
          eventName: 'connect.stream_opened',
          eventPayload: {
            sessionId: ticket.sessionId,
            streamType: ticket.streamType,
            scope: ticket.scope,
            peerId: peer.id,
            peerInstallationId: peer.peerInstallationId,
            originUserEmail: who.user.name,
          },
        })
        .catch(() => undefined);

      clientWs.on('message', (raw, isBinary) => {
        bumpIdle();
        if (peerWs.bufferedAmount > HARD_BUFFER_BYTES) {
          teardown(4008, 'Stream backpressure exceeded');
          return;
        }
        if (peerWs.readyState !== WebSocket.OPEN) return;
        const sealed = sealStreamFrame(sessionKey, 1, seqOut++, isBinary, toBuffer(raw));
        peerWs.send(sealed, { binary: true });
      });

      peerWs.on('message', (raw) => {
        bumpIdle();
        if (clientWs.bufferedAmount > HARD_BUFFER_BYTES) {
          teardown(4008, 'Client stream backpressure exceeded');
          return;
        }
        try {
          const opened = openStreamFrame(sessionKey, 2, seqIn++, toBuffer(raw));
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(opened.payload, { binary: opened.isBinary });
          }
        } catch {
          teardown(4002, 'Encrypted stream integrity check failed');
        }
      });

      clientWs.on('close', (c, r) => teardown(c, r.toString()));
      peerWs.on('close', (c, r) => teardown(c, r.toString()));
      clientWs.on('error', () => teardown(1011, 'Client stream error'));
      peerWs.on('error', () => teardown(1011, 'Peer stream error'));
    });
  }

  private async handleDestinationPeerUpgrade(
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): Promise<void> {
    const authCtx = await this.peerAuth.verifyIncomingHeaders({
      method: 'GET',
      path: PEER_WS_PATH,
      rawBody: '',
      header: (name) => {
        const val = req.headers[name.toLowerCase()];
        return Array.isArray(val) ? val[0] : val;
      },
    });

    const url = new URL(req.url ?? '/', 'http://api');
    const sessionId = url.searchParams.get('sessionId') ?? '';
    const streamTokenRaw = req.headers['x-servix-stream-token'];
    const streamToken = Array.isArray(streamTokenRaw) ? streamTokenRaw[0] ?? '' : (streamTokenRaw ?? '');
    if (!sessionId || !streamToken) {
      return this.reject(socket, 401, 'Missing destination stream credentials');
    }

    const token = await this.redeemRedisJson<DestStreamTokenPayload>(destStreamTokenKey(streamToken));
    if (
      !token ||
      token.peerId !== authCtx.peer.id ||
      token.sessionId !== sessionId ||
      !authCtx.peer.inboundPermissions.includes(token.scope)
    ) {
      return this.reject(socket, 403, 'Invalid stream token or insufficient permission');
    }

    if (this.streamRegistry.countForPeer(authCtx.peer.id) >= MAX_STREAMS_PER_PEER) {
      return this.reject(socket, 429, 'Concurrent stream limit reached');
    }

    const spec = resolveAndValidateStreamRequest(token.streamType, token.params);
    const delegatedMember = await this.prisma.member.findUnique({
      where: {
        organizationId_userId: {
          organizationId: token.orgId,
          userId: token.delegatedUserId,
        },
      },
      include: { organization: { select: { hostOwner: true } } },
    });
    if (
      !delegatedMember ||
      !delegatedMember.organization.hostOwner ||
      !can(delegatedMember.role, 'server:manage', { hostOwner: true }) ||
      (spec.area && !opens(delegatedMember.role, delegatedMember.areas, spec.area))
    ) {
      return this.reject(socket, 403, 'Delegated destination principal lacks required access');
    }

    const cols = clampSize(url.searchParams.get('cols'), 20, 400, 100);
    const rows = clampSize(url.searchParams.get('rows'), 5, 200, 30);
    const hostPath = buildHostAgentStreamPath(token.streamType, token.params, cols, rows);

    const upstream = new WebSocket(`ws+unix://${this.env.HOST_AGENT_SOCKET}:${hostPath}`, {
      headers: { authorization: `Bearer ${this.env.HOST_AGENT_TOKEN}` },
    });
    upstream.binaryType = 'nodebuffer';

    await new Promise<void>((resolve, reject) => {
      upstream.once('open', () => resolve());
      upstream.once('error', reject);
    }).catch(() => null);

    if (upstream.readyState !== WebSocket.OPEN) {
      return this.reject(socket, 502, 'Destination host agent unavailable');
    }

    const sessionKey = deriveStreamSessionKey(authCtx.peerSecret, token.sessionId, token.streamToken);

    this.peerWss.handleUpgrade(req, socket, head, (peerWs) => {
      peerWs.binaryType = 'nodebuffer';
      const openedAt = Date.now();
      let seqOut = 0;
      let seqIn = 0;
      let closed = false;
      let idleTimer: NodeJS.Timeout | null = null;
      let paused = false;

      const teardown = (code = 1000, reason = 'Stream closed') => {
        if (closed) return;
        closed = true;
        if (idleTimer) clearTimeout(idleTimer);
        sessionKey.fill(0);
        this.streamRegistry.unregister(token.sessionId);
        this.activeCleanups.delete(closeNow);
        if (peerWs.readyState === WebSocket.OPEN || peerWs.readyState === WebSocket.CONNECTING) {
          peerWs.close(code >= 1000 ? code : 1000, reason.slice(0, 120));
        }
        if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) {
          upstream.close();
        }
        void this.recorder
          .record({
            orgId: token.orgId,
            peerId: authCtx.peer.id,
            peerInstallationId: authCtx.peer.peerInstallationId,
            peerName: authCtx.peer.displayName,
            kind: 'stream_closed',
            detail: `Closed remote ${token.streamType} on ${token.targetResource} (${Math.round((Date.now() - openedAt) / 1000)}s)`,
            actorUserId: token.delegatedUserId,
            correlationId: token.sessionId,
            eventName: 'connect.stream_closed',
            eventPayload: {
              sessionId: token.sessionId,
              streamType: token.streamType,
              peerId: authCtx.peer.id,
              peerInstallationId: authCtx.peer.peerInstallationId,
              seconds: Math.max(0, Math.round((Date.now() - openedAt) / 1000)),
            },
          })
          .catch(() => undefined);
      };
      const closeNow = () => teardown(1001, 'Destination shutting down');
      this.activeCleanups.add(closeNow);

      const bumpIdle = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => teardown(4008, 'Stream idle timeout'), IDLE_TIMEOUT_MS);
        idleTimer.unref();
      };
      bumpIdle();

      this.streamRegistry.register({
        sessionId: token.sessionId,
        peerId: authCtx.peer.id,
        scope: token.scope,
        streamType: token.streamType,
        close: (code, reason) => teardown(code ?? 4003, reason ?? 'Permission revoked'),
      });

      void this.recorder
        .record({
          orgId: token.orgId,
          peerId: authCtx.peer.id,
          peerInstallationId: authCtx.peer.peerInstallationId,
          peerName: authCtx.peer.displayName,
          kind: 'stream_opened',
          detail: `Remote ${token.streamType} opened on ${token.targetResource} by ${token.originActor.email}`,
          actorUserId: token.delegatedUserId,
          correlationId: token.sessionId,
          eventName: 'connect.stream_opened',
          eventPayload: {
            sessionId: token.sessionId,
            streamType: token.streamType,
            scope: token.scope,
            peerId: authCtx.peer.id,
            peerInstallationId: authCtx.peer.peerInstallationId,
            originUserEmail: token.originActor.email,
            delegatedUserId: token.delegatedUserId,
          },
        })
        .catch(() => undefined);

      // Pause/resume host-agent socket reads under heavy peer backpressure
      const upSock = (upstream as unknown as { _socket?: Duplex })._socket;
      const peerSock = (peerWs as unknown as { _socket?: Duplex })._socket;
      peerSock?.on('drain', () => {
        if (paused && peerWs.bufferedAmount < HIGH_WATER_BYTES / 2) {
          paused = false;
          upSock?.resume();
        }
      });

      upstream.on('message', (raw, isBinary) => {
        bumpIdle();
        if (peerWs.readyState !== WebSocket.OPEN) return;
        if (peerWs.bufferedAmount > HARD_BUFFER_BYTES) {
          teardown(4008, 'Peer send buffer overflow');
          return;
        }
        const sealed = sealStreamFrame(sessionKey, 2, seqOut++, isBinary, toBuffer(raw));
        peerWs.send(sealed, { binary: true });
        if (!paused && peerWs.bufferedAmount > HIGH_WATER_BYTES) {
          paused = true;
          upSock?.pause();
        }
      });

      peerWs.on('message', (raw) => {
        bumpIdle();
        try {
          const opened = openStreamFrame(sessionKey, 1, seqIn++, toBuffer(raw));
          if (upstream.readyState === WebSocket.OPEN) {
            upstream.send(opened.payload, { binary: opened.isBinary });
          }
        } catch {
          teardown(4002, 'Encrypted stream frame verification failed');
        }
      });

      upstream.on('close', (code, reason) => teardown(code >= 4000 ? code : 1000, reason.toString()));
      peerWs.on('close', (code, reason) => teardown(code, reason.toString()));
      upstream.on('error', () => teardown(1011, 'Host agent stream error'));
      peerWs.on('error', () => teardown(1011, 'Peer stream socket error'));
    });
  }

  private async dialPinnedPeerWs(
    targets: Array<{ url: URL; pinnedIp: string; family: number; port: number }>,
    pathAndQuery: string,
    headers: Record<string, string>,
  ): Promise<WebSocket> {
    let lastErr: unknown;
    for (const target of targets) {
      const wsProto = target.url.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${target.url.host}${pathAndQuery}`;
      try {
        const ws = await new Promise<WebSocket>((resolve, reject) => {
          const client = new WebSocket(wsUrl, {
            headers,
            handshakeTimeout: 8_000,
            createConnection: () => {
              const rawSock = net.connect({
                host: target.pinnedIp,
                port: target.port,
                family: target.family,
              });
              return target.url.protocol === 'https:'
                ? tls.connect({
                    socket: rawSock,
                    servername: target.url.hostname,
                    rejectUnauthorized: true,
                  })
                : rawSock;
            },
          } as never);
          client.once('open', () => resolve(client));
          client.once('error', reject);
        });
        return ws;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr ?? new Error('Unable to dial remote peer stream');
  }
}
