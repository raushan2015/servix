// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer } from '@servix/database';
import { can, opens, type Area, type Permission } from '@servix/permissions';
import { CONNECT_PHASE1_SCOPES, type ConnectScope } from '@servix/types';
import { STEP_UP_SECONDS } from '../../../core/auth/step-up.js';
import type { RequestContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';

export interface OriginActorClaim {
  userId: string;
  email: string;
  name: string;
  role: string;
}

export interface StepUpProofClaim {
  verifiedAt: string;
  method: 'password_step_up' | 'mobile_bearer';
}

const PHASE1_SCOPE_SET = new Set<string>(CONNECT_PHASE1_SCOPES);

/**
 * Establishes and enforces destination-side authorization for inbound Servix Connect
 * Phase 2 operations and streams. Local admin privileges on the origin server never
 * escalate privileges on the destination server.
 */
@Injectable()
export class RemoteDelegationService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveDestinationContext(opts: {
    identity: ConnectIdentity;
    peer: ConnectPeer;
    scope: ConnectScope;
    localPermission: Permission;
    localArea?: Area;
    stepUpRequired?: boolean;
    originActor: OriginActorClaim;
    stepUpProof?: StepUpProofClaim;
    correlationId?: string;
  }): Promise<RequestContext> {
    const { identity, peer, scope, localPermission, localArea, stepUpRequired, originActor, stepUpProof } = opts;

    if (peer.trustStatus !== 'trusted') {
      throw problem(403, 'PEER_REVOKED', 'This peer connection has been revoked');
    }
    if (!peer.inboundPermissions.includes(scope)) {
      throw problem(403, 'PEER_SCOPE_DENIED', `Peer is not authorized for scope ${scope}`);
    }

    const isPhase1Read = PHASE1_SCOPE_SET.has(scope);
    if (!peer.delegatedUserId) {
      if (isPhase1Read) {
        // Preserve backward compatibility for Phase 1 read-only monitoring queries.
        const org = await this.prisma.organization.findUnique({
          where: { id: identity.organizationId },
          select: { timezone: true, hostOwner: true },
        });
        return {
          requestId: opts.correlationId ?? randomUUID(),
          organizationId: identity.organizationId,
          timezone: org?.timezone ?? 'UTC',
          hostOwner: org?.hostOwner === true,
          delegatedFromPeerId: peer.id,
          originActor: { userId: originActor.userId, email: originActor.email, name: originActor.name },
        };
      }
      throw problem(
        403,
        'DELEGATION_REQUIRED',
        'No delegated local account is assigned to this peer server. Assign a delegated account in Settings > Servix Connect.',
      );
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: identity.organizationId,
        userId: peer.delegatedUserId,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        organization: { select: { timezone: true, hostOwner: true } },
      },
    });
    if (!member || !member.user) {
      throw problem(403, 'DELEGATED_USER_INVALID', 'Assigned delegated account is not an active member of this workspace');
    }
    if (!member.organization.hostOwner) {
      throw problem(403, 'FORBIDDEN', 'Remote operations apply only to the host-owner workspace');
    }
    if (!can(member.role, localPermission, { hostOwner: true })) {
      throw problem(
        403,
        'DESTINATION_RBAC_DENIED',
        `Delegated user role (${member.role}) is not permitted to perform ${localPermission} on this server`,
      );
    }
    if (localArea && !opens(member.role, member.areas, localArea)) {
      throw problem(
        403,
        'DESTINATION_AREA_DENIED',
        `Delegated user account does not have access to server area "${localArea}"`,
      );
    }

    let remoteStepUpUntil: Date | undefined;
    if (stepUpProof) {
      const verifiedMs = Date.parse(stepUpProof.verifiedAt);
      const maxWindowMs = Math.min(STEP_UP_SECONDS * 1000, 15 * 60_000);
      if (Number.isFinite(verifiedMs) && Date.now() - verifiedMs <= maxWindowMs && verifiedMs <= Date.now() + 60_000) {
        remoteStepUpUntil = new Date(verifiedMs + maxWindowMs);
      }
    }
    if (stepUpRequired && (!remoteStepUpUntil || remoteStepUpUntil <= new Date())) {
      throw problem(403, 'STEP_UP_REQUIRED', 'Confirm your password to continue');
    }

    return {
      requestId: opts.correlationId ?? randomUUID(),
      userId: member.userId,
      sessionId: `connect:${peer.id}:${originActor.userId}`,
      userName: `${member.user.name} via ${peer.displayName} (${originActor.email})`,
      email: member.user.email,
      organizationId: identity.organizationId,
      timezone: member.organization.timezone,
      role: member.role,
      areas: member.areas,
      hostOwner: true,
      remoteStepUpUntil,
      delegatedFromPeerId: peer.id,
      originActor: { userId: originActor.userId, email: originActor.email, name: originActor.name },
    };
  }
}
