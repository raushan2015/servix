// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import {
  CONNECT_WRITE_OR_STREAM_SCOPES,
  deriveAccessLevel,
  type ConnectPermissionRequestView,
} from '@servix/types';
import type { DecidePermissionRequestInput } from '@servix/validation';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { badRequest, conflict, notFound, problem } from '../../../core/errors/problem.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toPermissionRequestView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';
import { PeerStreamRegistryService } from '../streaming/peer-stream-registry.service.js';

const WRITE_SCOPE_SET = new Set<string>(CONNECT_WRITE_OR_STREAM_SCOPES);

@Injectable()
export class DecidePermissionRequestCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly streamRegistry: PeerStreamRegistryService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(id: string, input: DecidePermissionRequestInput): Promise<ConnectPermissionRequestView> {
    const ctx = currentContext();
    const orgId = currentOrgId();
    const reqRow = await this.db.connectPermissionRequest.findFirst({
      where: { id },
      include: { peer: true },
    });
    if (!reqRow) throw notFound('Incoming permission request not found');
    if (reqRow.direction !== 'incoming') {
      throw conflict('INVALID_REQUEST_DIRECTION', 'Only incoming permission requests can be decided');
    }
    if (reqRow.status !== 'pending_approval') {
      throw conflict('REQUEST_ALREADY_HANDLED', `This permission request is already ${reqRow.status}`);
    }
    if (reqRow.expiresAt <= new Date()) {
      await this.db.connectPermissionRequest.update({
        where: { id: reqRow.id },
        data: { status: 'expired', decidedAt: new Date() },
      });
      throw problem(410, 'REQUEST_EXPIRED', 'This permission upgrade request has expired');
    }
    if (reqRow.peer.trustStatus !== 'trusted') {
      throw conflict('PEER_REVOKED', 'Peer connection is revoked');
    }

    const requestedSet = new Set(reqRow.requestedScopes);
    let finalScopes: string[] = [];
    let finalStatus: 'approved' | 'partially_approved' | 'rejected' = 'rejected';
    let approvedAccessLevel: string | null = null;
    let delegatedUserId = reqRow.peer.delegatedUserId;

    if (input.decision !== 'reject') {
      if (input.decision === 'approve') {
        finalScopes = [...reqRow.requestedScopes];
        finalStatus = 'approved';
      } else {
        const subset = [...new Set(input.grantedScopes ?? [])];
        if (subset.length === 0) {
          throw badRequest('SCOPES_REQUIRED', 'Partial approval requires selecting at least one requested scope');
        }
        for (const s of subset) {
          if (!requestedSet.has(s)) {
            throw badRequest('INVALID_SCOPE_SELECTION', `Scope ${s} was not part of the request`);
          }
        }
        finalScopes = subset;
        finalStatus = subset.length === reqRow.requestedScopes.length ? 'approved' : 'partially_approved';
      }

      approvedAccessLevel = deriveAccessLevel(finalScopes);
      const needsDelegation = finalScopes.some((s) => WRITE_SCOPE_SET.has(s));
      const candidateUserId = input.delegatedUserId ?? reqRow.peer.delegatedUserId ?? ctx.userId ?? null;
      if (needsDelegation && !candidateUserId) {
        throw badRequest('DELEGATED_USER_REQUIRED', 'Assign an active delegated user account for remote administration');
      }
      if (candidateUserId) {
        const member = await this.db.member.findFirst({
          where: { userId: candidateUserId },
          select: { userId: true },
        });
        if (!member) {
          throw badRequest('INVALID_DELEGATED_USER', 'Selected delegated account is not an active workspace member');
        }
        delegatedUserId = member.userId;
      }
    }

    const now = new Date();
    const prevInbound = reqRow.peer.inboundPermissions;

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.connectPermissionRequest.updateMany({
        where: { id: reqRow.id, organizationId: orgId, status: 'pending_approval' },
        data: {
          status: finalStatus,
          approvedAccessLevel,
          grantedScopes: finalScopes,
          decisionNote: input.note?.trim() || null,
          reviewedByUserId: ctx.userId ?? null,
          delegatedUserId: input.decision === 'reject' ? null : delegatedUserId,
          decidedAt: now,
        },
      });
      if (res.count !== 1) {
        throw conflict('REQUEST_ALREADY_HANDLED', 'This permission request was already handled');
      }

      if (input.decision !== 'reject') {
        await tx.connectPeer.update({
          where: { id: reqRow.peerId },
          data: {
            inboundPermissions: finalScopes,
            delegatedUserId,
          },
        });
      }

      return tx.connectPermissionRequest.findUniqueOrThrow({
        where: { id: reqRow.id },
        include: { peer: { select: { peerInstallationId: true, displayName: true } } },
      });
    });

    if (input.decision !== 'reject') {
      const nextSet = new Set(finalScopes);
      const removed = prevInbound.filter((s) => !nextSet.has(s));
      if (removed.length > 0) {
        this.streamRegistry.terminateByPeer(reqRow.peerId, removed);
      }
    }

    await this.recorder.record({
      orgId,
      peerId: reqRow.peerId,
      peerInstallationId: reqRow.peer.peerInstallationId,
      peerName: reqRow.peer.displayName,
      kind: 'permission_decided',
      detail:
        finalStatus === 'rejected'
          ? `Rejected permission upgrade request from ${reqRow.peer.displayName}`
          : `Granted ${finalStatus === 'approved' ? 'requested' : 'partial'} permissions (${finalScopes.length} scopes) to ${reqRow.peer.displayName}`,
      eventName: 'connect.permission_decided',
      eventPayload: {
        requestId: updated.id,
        peerId: reqRow.peerId,
        peerInstallationId: reqRow.peer.peerInstallationId,
        peerName: reqRow.peer.displayName,
        status: finalStatus,
        grantedScopes: finalScopes,
        delegatedUserId: input.decision === 'reject' ? null : delegatedUserId,
      },
    });

    if (reqRow.peer.peerSecretSealed && reqRow.remoteRequestId) {
      const identity = await this.identityService.ensureIdentity(orgId);
      await this.peerClient
        .callTrustedPeer({
          identity,
          peer: reqRow.peer,
          method: 'POST',
          path: '/api/v1/connect/peer/permission-requests/result',
          body: {
            remoteRequestId: reqRow.remoteRequestId,
            status: finalStatus,
            approvedAccessLevel,
            grantedScopes: finalScopes,
            decisionNote: updated.decisionNote,
            decidedAt: now.toISOString(),
          },
          timeoutMs: 5_000,
        })
        .catch(() => undefined);
    }

    return toPermissionRequestView(updated);
  }
}
