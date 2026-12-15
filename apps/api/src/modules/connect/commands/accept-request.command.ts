// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { CONNECT_WRITE_OR_STREAM_SCOPES, type ConnectPeerView } from '@servix/types';
import type { AcceptConnectionRequestInput } from '@servix/validation';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { badRequest, conflict, notFound, problem } from '../../../core/errors/problem.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { generatePeerSecret } from '../shared/connect-crypto.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toPeerView } from '../shared/connect-mapper.js';
import { HandshakeFinalizer } from '../shared/handshake-finalizer.js';
import { PeerClientService } from '../shared/peer-client.service.js';

@Injectable()
export class AcceptRequestCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly secrets: SecretBox,
    private readonly identityService: ConnectIdentityService,
    private readonly finalizer: HandshakeFinalizer,
    private readonly peerClient: PeerClientService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(id: string, input: AcceptConnectionRequestInput): Promise<ConnectPeerView> {
    const orgId = currentOrgId();
    const request = await this.db.connectRequest.findFirst({ where: { id } });
    if (!request) throw notFound('Incoming connection request not found');
    if (request.direction !== 'incoming') {
      throw conflict('INVALID_REQUEST_DIRECTION', 'Only incoming connection requests can be accepted');
    }
    if (request.status !== 'pending_approval') {
      throw conflict('REQUEST_ALREADY_HANDLED', `This request is already ${request.status}`);
    }
    if (request.expiresAt <= new Date()) {
      await this.db.connectRequest.update({ where: { id: request.id }, data: { status: 'expired', respondedAt: new Date() } });
      throw problem(410, 'REQUEST_EXPIRED', 'This connection request has expired');
    }

    const identity = await this.identityService.ensureIdentity(orgId);
    const peerSecret = generatePeerSecret();
    const grantedScopes = [...new Set(input.grantedScopes)];
    const writeScopes = new Set<string>(CONNECT_WRITE_OR_STREAM_SCOPES);
    const hasWriteScope = grantedScopes.some((s) => writeScopes.has(s));
    if (hasWriteScope && !input.delegatedUserId) {
      throw badRequest(
        'DELEGATED_USER_REQUIRED',
        'Granting administrative or streaming scopes requires assigning a delegated local account.',
      );
    }
    if (input.delegatedUserId) {
      const m = await this.db.member.findFirst({ where: { userId: input.delegatedUserId }, select: { userId: true } });
      if (!m) throw badRequest('INVALID_DELEGATED_USER', 'Selected delegated user is not a member of this organization');
    }
    const now = new Date();

    const peer = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.connectRequest.updateMany({
        where: { id: request.id, organizationId: orgId, status: 'pending_approval' },
        data: {
          status: 'accepted',
          grantedScopes,
          pendingSecretSealed: this.secrets.seal(peerSecret),
          respondedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw conflict('REQUEST_ALREADY_HANDLED', 'This incoming connection request was already handled');
      }
      return this.finalizer.ensurePeerRecordFromIncomingAccept(
        {
          identity,
          request,
          peerSecret,
          grantedScopes,
          delegatedUserId: input.delegatedUserId ?? null,
        },
        tx,
      );
    });

    const envelope = this.finalizer.buildAcceptEnvelope({
      identity,
      request,
      peerSecret,
      grantedScopes,
    });

    // Attempt direct callback to requester; if requester explicitly cancelled, roll back unconfirmed trust cleanly.
    const cbRes = await this.peerClient
      .requestJson<{ code?: string }>({
        baseUrl: request.peerAddress,
        method: 'POST',
        path: '/api/v1/connect/peer/handshake/accept',
        body: envelope,
        timeoutMs: 5_000,
      })
      .catch(() => undefined);

    if (cbRes && cbRes.status === 409 && cbRes.body?.code === 'REQUEST_CANCELLED') {
      await this.prisma.$transaction(async (tx) => {
        await tx.connectRequest.update({
          where: { id: request.id },
          data: { status: 'cancelled', pendingSecretSealed: null, respondedAt: new Date() },
        });
        await tx.connectPeerGrant.deleteMany({ where: { peerId: peer.id } });
        await tx.connectPeer.update({
          where: { id: peer.id },
          data: {
            trustStatus: 'revoked',
            availabilityStatus: 'offline',
            revokedAt: new Date(),
            peerSecretSealed: null,
            previousSecretSealed: null,
            previousSecretExpiresAt: null,
            pendingSecretSealed: null,
            pendingCredentialVersion: null,
            lastError: 'Connection request was cancelled by requester before handshake completion',
          },
        });
      });
      throw conflict('REQUEST_CANCELLED', 'The requesting server already cancelled this connection request');
    }

    await this.recorder.record({
      orgId,
      peerId: peer.id,
      peerInstallationId: peer.peerInstallationId,
      peerName: peer.displayName,
      kind: 'request_accepted',
      detail: `Accepted connection from ${peer.displayName} (${grantedScopes.join(', ')})`,
      eventName: 'connect.request_accepted',
      eventPayload: {
        requestId: request.id,
        peerInstallationId: peer.peerInstallationId,
        peerName: peer.displayName,
        scopes: grantedScopes,
      },
    });

    return toPeerView(peer);
  }
}
