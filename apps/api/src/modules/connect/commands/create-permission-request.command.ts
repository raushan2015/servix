// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { can } from '@servix/permissions';
import { deriveAccessLevel, type ConnectPermissionRequestView } from '@servix/types';
import type { CreatePermissionRequestInput } from '@servix/validation';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { badRequest, conflict, notFound, problem } from '../../../core/errors/problem.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { supportsRemoteAdminProtocol, toPermissionRequestView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';
import { PermissionRequestSyncService } from '../shared/permission-request-sync.js';

const REQUEST_TTL_MS = 24 * 60 * 60_000;

@Injectable()
export class CreatePermissionRequestCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly sync: PermissionRequestSyncService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(peerId: string, input: CreatePermissionRequestInput): Promise<ConnectPermissionRequestView> {
    const ctx = currentContext();
    const orgId = currentOrgId();
    if (!ctx.hostOwner) {
      throw problem(403, 'FORBIDDEN', 'Remote connected servers are managed only within the host-owner workspace');
    }

    const peer = await this.db.connectPeer.findFirst({ where: { id: peerId } });
    if (!peer) throw notFound('Connected server not found');
    if (peer.trustStatus !== 'trusted') {
      throw conflict('PEER_REVOKED', 'Cannot request permissions for a revoked peer connection');
    }
    if (!supportsRemoteAdminProtocol(peer.protocolVersion)) {
      throw problem(
        409,
        'PROTOCOL_UPGRADE_REQUIRED',
        `Remote server "${peer.displayName}" runs Servix Connect protocol v${peer.protocolVersion}, which supports read-only monitoring only. Upgrade the remote server to protocol v2.0 for remote administration.`,
      );
    }

    const hasRoleViewRemote = Boolean(ctx.role && can(ctx.role, 'connect:view_remote', { hostOwner: true }));
    if (!hasRoleViewRemote && ctx.userId) {
      const grant = await this.db.connectPeerGrant.findFirst({
        where: { peerId: peer.id, userId: ctx.userId },
        select: { id: true },
      });
      if (!grant) {
        throw problem(403, 'REMOTE_ACCESS_DENIED', 'Your account has not been granted access to this connected server');
      }
    }

    const identity = await this.identityService.ensureIdentity(orgId);

    const existingPending = await this.db.connectPermissionRequest.findFirst({
      where: {
        peerId: peer.id,
        direction: 'outgoing',
        status: 'pending_approval',
        expiresAt: { gt: new Date() },
      },
      include: { peer: true },
    });
    if (existingPending) {
      const synced = await this.sync.syncOutgoing(identity, existingPending);
      if (synced.status === 'pending_approval') {
        throw conflict(
          'PERMISSION_REQUEST_PENDING',
          'A permission upgrade request for this server is already awaiting approval',
        );
      }
    }

    const requestedScopes = [...new Set(input.requestedScopes)];
    if (requestedScopes.length === 0) {
      throw badRequest('SCOPES_REQUIRED', 'Select at least one permission scope');
    }

    const requestId = randomUUID();
    const expiresAt = new Date(Date.now() + REQUEST_TTL_MS);

    await this.peerClient.callTrustedPeer({
      identity,
      peer,
      method: 'POST',
      path: '/api/v1/connect/peer/permission-requests',
      body: {
        remoteRequestId: requestId,
        requestedAccessLevel:
          input.accessLevel === 'custom' ? deriveAccessLevel(requestedScopes) : input.accessLevel,
        requestedScopes,
        reason: input.reason?.trim() || null,
        originUserId: ctx.userId,
        originUserEmail: ctx.email,
        originUserName: ctx.userName,
        expiresAt: expiresAt.toISOString(),
      },
      timeoutMs: 10_000,
    });

    const created = await this.db.connectPermissionRequest.create({
      data: {
        id: requestId,
        organizationId: orgId,
        peerId: peer.id,
        direction: 'outgoing',
        remoteRequestId: requestId,
        requestedAccessLevel: input.accessLevel,
        requestedScopes,
        reason: input.reason?.trim() || null,
        requestedByUserId: ctx.userId ?? null,
        requestedByEmail: ctx.email ?? null,
        requestedByName: ctx.userName ?? null,
        status: 'pending_approval',
        expiresAt,
      },
      include: { peer: { select: { peerInstallationId: true, displayName: true } } },
    });

    await this.recorder.record({
      orgId,
      peerId: peer.id,
      peerInstallationId: peer.peerInstallationId,
      peerName: peer.displayName,
      kind: 'permission_requested',
      detail: `Requested ${input.accessLevel} permissions (${requestedScopes.length} scopes) on ${peer.displayName}`,
      eventName: 'connect.permission_requested',
      eventPayload: {
        requestId: created.id,
        peerId: peer.id,
        peerInstallationId: peer.peerInstallationId,
        peerName: peer.displayName,
        requestedAccessLevel: input.accessLevel,
        requestedScopes,
      },
    });

    return toPermissionRequestView(created);
  }
}
