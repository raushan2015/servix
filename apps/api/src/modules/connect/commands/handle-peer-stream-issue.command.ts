// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { PeerStreamIssueFrameInput } from '@servix/validation';
import { Redis } from 'ioredis';
import { problem } from '../../../core/errors/problem.js';
import { REDIS } from '../../../core/redis/redis.module.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';
import { RemoteDelegationService } from '../shared/remote-delegation.service.js';
import { PeerStreamRegistryService } from '../streaming/peer-stream-registry.service.js';
import {
  MAX_STREAMS_PER_PEER,
  STREAM_TICKET_TTL_SECONDS,
  resolveAndValidateStreamRequest,
} from '../streaming/stream-spec.js';

export const destStreamTokenKey = (token: string) =>
  `connect:dest-stream:${createHash('sha256').update(token).digest('hex')}`;

export interface DestStreamTokenPayload {
  peerId: string;
  peerInstallationId: string;
  peerName: string;
  orgId: string;
  delegatedUserId: string;
  originActor: PeerStreamIssueFrameInput['originActor'];
  scope: string;
  streamType: 'terminal' | 'container_shell' | 'vm_console';
  params: Record<string, string>;
  targetResource: string;
  sessionId: string;
  streamToken: string;
}

@Injectable()
export class HandlePeerStreamIssueCommand {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly delegation: RemoteDelegationService,
    private readonly streamRegistry: PeerStreamRegistryService,
  ) {}

  async execute(
    ctx: AuthenticatedPeerContext,
    input: PeerStreamIssueFrameInput,
  ): Promise<{ sessionId: string; streamToken: string; expiresAt: string }> {
    const spec = resolveAndValidateStreamRequest(input.streamType, input.params);

    if (this.streamRegistry.countForPeer(ctx.peer.id) >= MAX_STREAMS_PER_PEER) {
      throw problem(429, 'TOO_MANY_STREAMS', 'Maximum concurrent remote streams reached on destination');
    }

    const delegatedCtx = await this.delegation.resolveDestinationContext({
      identity: ctx.identity,
      peer: ctx.peer,
      scope: spec.scope,
      localPermission: 'server:manage',
      localArea: spec.area,
      stepUpRequired: spec.stepUp,
      originActor: input.originActor,
      stepUpProof: input.stepUpProof,
    });

    if (!delegatedCtx.userId) {
      throw problem(403, 'DELEGATED_USER_REQUIRED', 'No active delegated user configured for interactive remote streams');
    }

    const sessionId = randomUUID();
    const streamToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + STREAM_TICKET_TTL_SECONDS * 1000).toISOString();

    const tokenPayload: DestStreamTokenPayload = {
      peerId: ctx.peer.id,
      peerInstallationId: ctx.peer.peerInstallationId,
      peerName: ctx.peer.displayName,
      orgId: ctx.identity.organizationId,
      delegatedUserId: delegatedCtx.userId,
      originActor: input.originActor,
      scope: spec.scope,
      streamType: spec.streamType,
      params: spec.normalizedParams,
      targetResource: spec.targetResource,
      sessionId,
      streamToken,
    };

    await this.redis.set(
      destStreamTokenKey(streamToken),
      JSON.stringify(tokenPayload),
      'EX',
      STREAM_TICKET_TTL_SECONDS,
    );

    return { sessionId, streamToken, expiresAt };
  }
}
