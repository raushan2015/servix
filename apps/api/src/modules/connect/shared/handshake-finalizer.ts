// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer, ConnectRequest, Prisma } from '@servix/database';
import { CONNECT_SCOPES, type ConnectPeerView } from '@servix/types';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import {
  computeRequestHmac,
  openEnvelope,
  sealEnvelope,
  sha256Hex,
  signEd25519,
  verifyEd25519,
} from './connect-crypto.js';
import { ConnectEventRecorder } from './connect-event-recorder.js';
import { ConnectIdentityService } from './connect-identity.service.js';
import { toPeerView } from './connect-mapper.js';
import { PeerClientService } from './peer-client.service.js';

export interface HandshakeAcceptSecretPayload {
  peerSecret: string;
  grantedScopes: string[];
  peerAppVersion: string;
  peerProtocolVersion: string;
  peerDisplayName: string;
}

@Injectable()
export class HandshakeFinalizer {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: SecretBox,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  /**
   * Completes an accepted outgoing request on the requester side (Server 1):
   * verifies Server 2's signed+encrypted acceptance envelope, stores the trusted ConnectPeer,
   * and sends mutual confirmation (`POST /connect/peer/handshake/confirm`) to Server 2.
   */
  async finalizeAcceptedOutgoing(opts: {
    identity: ConnectIdentity;
    request: ConnectRequest;
    peerEphemeralPublicKey: string;
    nonce: string;
    timestamp: string;
    signature: string;
    encryptedPayload: string;
  }): Promise<ConnectPeerView> {
    const { identity, request } = opts;
    const msg = `servix-accept-v1:${request.remoteRequestId ?? request.id}:${request.peerInstallationId}:${identity.installationId}:${opts.nonce}:${opts.timestamp}:${sha256Hex(opts.encryptedPayload)}`;
    if (!verifyEd25519(request.peerPublicKey, msg, opts.signature)) {
      throw new Error('Peer acceptance signature verification failed');
    }

    const aad = `${request.peerInstallationId}:${identity.installationId}:${identity.fingerprint}:${opts.nonce}:${request.remoteRequestId ?? request.id}`;
    const plaintext = openEnvelope({
      recipientKxPrivateKeyPem: this.identityService.unsealKxPrivateKey(identity),
      senderEphemeralPublicKeyB64: opts.peerEphemeralPublicKey,
      nonce: opts.nonce,
      aad,
      encryptedPayload: opts.encryptedPayload,
    });
    const secretData = JSON.parse(plaintext) as HandshakeAcceptSecretPayload;
    if (!secretData.peerSecret) throw new Error('Missing peer secret in acceptance envelope');

    const now = new Date();
    const peer = await this.prisma.$transaction(async (tx) => {
      const p = await tx.connectPeer.upsert({
        where: {
          organizationId_peerInstallationId: {
            organizationId: identity.organizationId,
            peerInstallationId: request.peerInstallationId,
          },
        },
        create: {
          organizationId: identity.organizationId,
          peerInstallationId: request.peerInstallationId,
          displayName: secretData.peerDisplayName || request.peerDisplayName,
          publicKey: request.peerPublicKey,
          kxPublicKey: request.peerKxPublicKey,
          fingerprint: request.peerFingerprint,
          primaryAddress: request.peerAddress,
          knownAddresses: [request.peerAddress],
          appVersion: secretData.peerAppVersion || request.peerAppVersion,
          protocolVersion: secretData.peerProtocolVersion || request.peerProtocolVersion,
          capabilities: [...CONNECT_SCOPES],
          trustStatus: 'trusted',
          availabilityStatus: 'online',
          inboundPermissions: [],
          outboundPermissions: secretData.grantedScopes,
          delegatedUserId: null,
          peerSecretSealed: this.secrets.seal(secretData.peerSecret),
          pendingSecretSealed: null,
          pendingCredentialVersion: null,
          previousSecretSealed: null,
          previousSecretExpiresAt: null,
          credentialVersion: 1,
          lastSeenAt: now,
          connectedAt: now,
        },
        update: {
          displayName: secretData.peerDisplayName || request.peerDisplayName,
          publicKey: request.peerPublicKey,
          kxPublicKey: request.peerKxPublicKey,
          fingerprint: request.peerFingerprint,
          primaryAddress: request.peerAddress,
          knownAddresses: [request.peerAddress],
          appVersion: secretData.peerAppVersion || request.peerAppVersion,
          protocolVersion: secretData.peerProtocolVersion || request.peerProtocolVersion,
          trustStatus: 'trusted',
          availabilityStatus: 'online',
          // Never auto-grant or retain reverse-direction inbound permissions across reconnects; admin must explicitly grant them.
          inboundPermissions: [],
          outboundPermissions: secretData.grantedScopes,
          delegatedUserId: null,
          peerSecretSealed: this.secrets.seal(secretData.peerSecret),
          pendingSecretSealed: null,
          pendingCredentialVersion: null,
          previousSecretSealed: null,
          previousSecretExpiresAt: null,
          credentialVersion: { increment: 1 },
          revokedAt: null,
          lastError: null,
          consecutiveFailures: 0,
          lastSeenAt: now,
        },
      });

      await tx.connectPeerGrant.deleteMany({ where: { peerId: p.id } });

      await tx.connectRequest.update({
        where: { id: request.id },
        data: {
          status: 'accepted',
          grantedScopes: secretData.grantedScopes,
          respondedAt: now,
        },
      });

      return p;
    });

    // Send mutual confirmation back to Server 2 (best-effort if Server 2 expects explicit confirm).
    if (request.remoteRequestId) {
      const confirmNonce = randomBytes(16).toString('base64url');
      const confirmTs = new Date().toISOString();
      const confirmCanonical = `servix-confirm-v1:${request.remoteRequestId}:${identity.installationId}:${request.peerInstallationId}:${confirmNonce}:${confirmTs}`;
      const signature = signEd25519(this.identityService.unsealPrivateKey(identity), confirmCanonical);
      const hmac = computeRequestHmac(secretData.peerSecret, confirmCanonical);
      await this.peerClient.requestJson({
        baseUrl: request.peerAddress,
        method: 'POST',
        path: '/api/v1/connect/peer/handshake/confirm',
        body: {
          requestId: request.remoteRequestId,
          requesterInstallationId: identity.installationId,
          timestamp: confirmTs,
          nonce: confirmNonce,
          signature,
          hmac,
        },
        timeoutMs: 6_000,
      }).catch(() => undefined);
    }

    await this.recorder.record({
      orgId: identity.organizationId,
      peerId: peer.id,
      peerInstallationId: peer.peerInstallationId,
      peerName: peer.displayName,
      kind: 'peer_connected',
      detail: `Mutually authenticated connection established with ${peer.displayName}`,
      eventName: 'connect.peer_connected',
      eventPayload: { peerId: peer.id, peerInstallationId: peer.peerInstallationId, peerName: peer.displayName },
    });

    return toPeerView(peer);
  }

  /** Builds the encrypted + signed acceptance envelope for Server 1 (used by push callback or poll). */
  buildAcceptEnvelope(opts: {
    identity: ConnectIdentity;
    request: ConnectRequest;
    peerSecret: string;
    grantedScopes: string[];
  }) {
    const { identity, request, peerSecret, grantedScopes } = opts;
    const nonce = randomBytes(16).toString('base64url');
    const timestamp = new Date().toISOString();
    // Canonical handshake ID is the responder's request ID (`request.id` on responder === `request.remoteRequestId` on requester).
    const remoteReqId = request.id;
    const aad = `${identity.installationId}:${request.peerInstallationId}:${request.peerFingerprint}:${nonce}:${remoteReqId}`;
    const payload: HandshakeAcceptSecretPayload = {
      peerSecret,
      grantedScopes,
      peerAppVersion: this.identityService.toPeerInfo(identity).appVersion,
      peerProtocolVersion: this.identityService.toPeerInfo(identity).protocolVersion,
      peerDisplayName: identity.displayName,
    };
    const sealed = sealEnvelope({
      recipientKxPublicKeyB64: request.peerKxPublicKey,
      nonce,
      aad,
      plaintext: JSON.stringify(payload),
    });
    const msg = `servix-accept-v1:${remoteReqId}:${identity.installationId}:${request.peerInstallationId}:${nonce}:${timestamp}:${sha256Hex(sealed.encryptedPayload)}`;
    const signature = signEd25519(this.identityService.unsealPrivateKey(identity), msg);
    return {
      remoteRequestId: remoteReqId,
      peerInstallationId: identity.installationId,
      peerEphemeralPublicKey: sealed.ephemeralPublicKeyB64,
      nonce,
      timestamp,
      signature,
      encryptedPayload: sealed.encryptedPayload,
    };
  }

  async syncOutgoingRequest(identity: ConnectIdentity, request: ConnectRequest): Promise<ConnectRequest> {
    if (request.direction !== 'outgoing' || request.status !== 'pending_approval' || !request.remoteRequestId) {
      return request;
    }
    const nonce = randomBytes(16).toString('base64url');
    const timestamp = new Date().toISOString();
    const msg = `servix-poll-v1:${request.remoteRequestId}:${identity.installationId}:${timestamp}:${nonce}`;
    const signature = signEd25519(this.identityService.unsealPrivateKey(identity), msg);

    try {
      const res = await this.peerClient.requestJson<{
        status: string;
        envelope?: {
          remoteRequestId: string;
          peerInstallationId: string;
          peerEphemeralPublicKey: string;
          nonce: string;
          timestamp: string;
          signature: string;
          encryptedPayload: string;
        };
      }>({
        baseUrl: request.peerAddress,
        method: 'POST',
        path: `/api/v1/connect/peer/requests/${request.remoteRequestId}/poll`,
        body: {
          requesterInstallationId: identity.installationId,
          timestamp,
          nonce,
          signature,
        },
        timeoutMs: 3_000,
      });

      if (res.status !== 200 && res.status !== 201) return request;
      if (res.body.status === 'accepted' && res.body.envelope) {
        await this.finalizeAcceptedOutgoing({
          identity,
          request,
          ...res.body.envelope,
        });
        return (await this.prisma.connectRequest.findUnique({ where: { id: request.id } })) ?? request;
      }
      if (res.body.status === 'rejected' || res.body.status === 'expired' || res.body.status === 'cancelled') {
        const updated = await this.prisma.connectRequest.update({
          where: { id: request.id },
          data: { status: res.body.status, respondedAt: new Date() },
        });
        if (res.body.status === 'rejected') {
          await this.recorder.record({
            orgId: identity.organizationId,
            peerInstallationId: request.peerInstallationId,
            peerName: request.peerDisplayName,
            kind: 'request_rejected',
            detail: `${request.peerDisplayName} rejected the connection request`,
            eventName: 'connect.request_rejected',
            eventPayload: { requestId: request.id, peerInstallationId: request.peerInstallationId, peerName: request.peerDisplayName },
          });
        }
        return updated;
      }
    } catch {
      /* peer temporarily unreachable; leave pending_approval until next sync or expiry */
    }
    return request;
  }

  async ensurePeerRecordFromIncomingAccept(
    opts: {
      identity: ConnectIdentity;
      request: ConnectRequest;
      peerSecret: string;
      grantedScopes: string[];
      delegatedUserId?: string | null;
    },
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<ConnectPeer> {
    const { identity, request, peerSecret, grantedScopes, delegatedUserId = null } = opts;
    const now = new Date();
    const peer = await db.connectPeer.upsert({
      where: {
        organizationId_peerInstallationId: {
          organizationId: identity.organizationId,
          peerInstallationId: request.peerInstallationId,
        },
      },
      create: {
        organizationId: identity.organizationId,
        peerInstallationId: request.peerInstallationId,
        displayName: request.peerDisplayName,
        publicKey: request.peerPublicKey,
        kxPublicKey: request.peerKxPublicKey,
        fingerprint: request.peerFingerprint,
        primaryAddress: request.peerAddress,
        knownAddresses: [request.peerAddress],
        appVersion: request.peerAppVersion,
        protocolVersion: request.peerProtocolVersion,
        capabilities: [...CONNECT_SCOPES],
        trustStatus: 'trusted',
        availabilityStatus: 'online',
        inboundPermissions: grantedScopes,
        // Outbound permissions toward the requester stay empty until the requester explicitly grants them.
        outboundPermissions: [],
        delegatedUserId,
        peerSecretSealed: this.secrets.seal(peerSecret),
        pendingSecretSealed: null,
        pendingCredentialVersion: null,
        previousSecretSealed: null,
        previousSecretExpiresAt: null,
        credentialVersion: 1,
        connectedAt: now,
        lastSeenAt: now,
      },
      update: {
        displayName: request.peerDisplayName,
        publicKey: request.peerPublicKey,
        kxPublicKey: request.peerKxPublicKey,
        fingerprint: request.peerFingerprint,
        primaryAddress: request.peerAddress,
        knownAddresses: [request.peerAddress],
        appVersion: request.peerAppVersion,
        protocolVersion: request.peerProtocolVersion,
        trustStatus: 'trusted',
        availabilityStatus: 'online',
        inboundPermissions: grantedScopes,
        outboundPermissions: [],
        delegatedUserId,
        peerSecretSealed: this.secrets.seal(peerSecret),
        pendingSecretSealed: null,
        pendingCredentialVersion: null,
        previousSecretSealed: null,
        previousSecretExpiresAt: null,
        credentialVersion: { increment: 1 },
        revokedAt: null,
        lastError: null,
        consecutiveFailures: 0,
        lastSeenAt: now,
      },
    });
    await db.connectPeerGrant.deleteMany({ where: { peerId: peer.id } });
    return peer;
  }
}
