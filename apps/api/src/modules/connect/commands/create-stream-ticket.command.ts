// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { can, opens } from '@servix/permissions';
import type { ConnectRemoteStreamTicketView } from '@servix/types';
import type { CreateRemoteStreamTicketInput } from '@servix/validation';
import { Redis } from 'ioredis';
import { StepUpService } from '../../../core/auth/step-up.js';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { notFound, problem } from '../../../core/errors/problem.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { supportsRemoteAdminProtocol } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';
import { PeerStreamRegistryService } from '../streaming/peer-stream-registry.service.js';
import { MAX_STREAMS_PER_PEER, STREAM_TICKET_TTL_SECONDS, resolveAndValidateStreamRequest } from '../streaming/stream-spec.js';

export const originStreamTicketKey = (ticket: string) =>
  `connect:origin-stream:${createHash('sha256').update(ticket).digest('hex')}`;

export interface OriginStreamTicketPayload {
  peerId: string;
  peerInstallationId: string;
  orgId: string;
  userId: string;
  userName: string;
  scope: string;
  streamType: 'terminal' | 'container_shell' | 'vm_console';
  params: Record<string, string>;
  sessionId: string;
  streamToken: string;
}

@Injectable()
export class CreateStreamTicketCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly stepUp: StepUpService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly streamRegistry: PeerStreamRegistryService,
  ) {}

  async execute(
    peerId: string,
    input: CreateRemoteStreamTicketInput,
  ): Promise<ConnectRemoteStreamTicketView> {
    const spec = resolveAndValidateStreamRequest(input.streamType, input.params);
    const ctx = currentContext();
    const orgId = currentOrgId();
    if (!ctx.hostOwner || !ctx.userId || !ctx.role) {
      throw problem(403, 'FORBIDDEN', 'Interactive remote streams require an authorized host-owner workspace user');
    }
    if (!can(ctx.role, 'server:manage', { hostOwner: true }) || ctx.readOnlyKey) {
      throw problem(403, 'FORBIDDEN', 'Your role or API key does not permit interactive server sessions');
    }
    if (spec.area && !opens(ctx.role, ctx.areas ?? [], spec.area)) {
      throw problem(403, 'AREA_NOT_ALLOWED', 'This part of the server was not given to your account.');
    }

    const peer = await this.db.connectPeer.findFirst({ where: { id: peerId } });
    if (!peer) throw notFound('Connected server not found');
    if (peer.trustStatus !== 'trusted') {
      throw problem(403, 'PEER_REVOKED', 'This peer connection has been revoked');
    }
    if (!supportsRemoteAdminProtocol(peer.protocolVersion)) {
      throw problem(409, 'PROTOCOL_UPGRADE_REQUIRED', 'Connected server does not support Phase 2 peer streaming');
    }

    if (!can(ctx.role, 'connect:view_remote', { hostOwner: true })) {
      const grant = await this.db.connectPeerGrant.findFirst({
        where: { peerId: peer.id, userId: ctx.userId },
        select: { id: true },
      });
      if (!grant) {
        throw problem(403, 'REMOTE_ACCESS_DENIED', 'Your account has not been granted access to this connected server');
      }
    }

    if (!peer.outboundPermissions.includes(spec.scope)) {
      throw problem(
        403,
        'PEER_SCOPE_DENIED',
        `Remote server "${peer.displayName}" has not granted "${spec.scope}" permission.`,
      );
    }

    const stepUpUntil = await this.stepUp.until(ctx.sessionId);
    if (spec.stepUp && !stepUpUntil) {
      throw problem(403, 'STEP_UP_REQUIRED', 'Confirm your password to continue');
    }

    if (this.streamRegistry.countForPeer(peer.id) >= MAX_STREAMS_PER_PEER) {
      throw problem(429, 'TOO_MANY_STREAMS', 'Maximum concurrent interactive streams reached for this server');
    }

    const identity = await this.identityService.ensureIdentity(orgId);
    const { data } = await this.peerClient.callTrustedPeer<{
      sessionId: string;
      streamToken: string;
      expiresAt: string;
    }>({
      identity,
      peer,
      method: 'POST',
      path: '/api/v1/connect/peer/stream/issue',
      body: {
        streamType: spec.streamType,
        params: spec.normalizedParams,
        originActor: {
          userId: ctx.userId,
          email: ctx.email ?? ctx.userId,
          name: ctx.userName ?? 'Servix Admin',
          role: ctx.role,
        },
        ...(stepUpUntil
          ? {
              stepUpProof: {
                verifiedAt: new Date().toISOString(),
                method: ctx.mobileBearerSession ? 'mobile_bearer' : 'password_step_up',
              },
            }
          : {}),
      },
      timeoutMs: 10_000,
    });

    const ticket = randomBytes(32).toString('base64url');
    const payload: OriginStreamTicketPayload = {
      peerId: peer.id,
      peerInstallationId: peer.peerInstallationId,
      orgId,
      userId: ctx.userId,
      userName: ctx.userName ?? 'Servix Admin',
      scope: spec.scope,
      streamType: spec.streamType,
      params: spec.normalizedParams,
      sessionId: data.sessionId,
      streamToken: data.streamToken,
    };

    await this.redis.set(
      originStreamTicketKey(ticket),
      JSON.stringify(payload),
      'EX',
      STREAM_TICKET_TTL_SECONDS,
    );

    return {
      ticket,
      sessionId: data.sessionId,
      peerId: peer.id,
      streamType: spec.streamType,
      expiresAt: data.expiresAt,
    };
  }
}
