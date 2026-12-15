// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectPeerView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { conflict, notFound } from '../../../core/errors/problem.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { generatePeerSecret, sealEnvelope } from '../shared/connect-crypto.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toPeerView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';

@Injectable()
export class RotatePeerCredentialsCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly secrets: SecretBox,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(id: string): Promise<ConnectPeerView> {
    const orgId = currentOrgId();
    const peer = await this.db.connectPeer.findFirst({ where: { id } });
    if (!peer) throw notFound('Connected server not found');
    if (peer.trustStatus !== 'trusted' || !peer.peerSecretSealed) {
      throw conflict('PEER_REVOKED', 'Cannot rotate credentials for a revoked peer');
    }

    const identity = await this.identityService.ensureIdentity(orgId);
    const nextVersion = peer.credentialVersion + 1;

    // Persist staged nextSecret locally BEFORE transmitting it remotely so lost responses never desynchronize trust.
    let nextSecret: string;
    let pendingSealed: string;
    if (peer.pendingSecretSealed && peer.pendingCredentialVersion === nextVersion) {
      pendingSealed = peer.pendingSecretSealed;
      nextSecret = this.secrets.open(pendingSealed);
    } else {
      nextSecret = generatePeerSecret();
      pendingSealed = this.secrets.seal(nextSecret);
      await this.db.connectPeer.update({
        where: { id: peer.id },
        data: {
          pendingSecretSealed: pendingSealed,
          pendingCredentialVersion: nextVersion,
        },
      });
    }

    const stagedPeer = {
      ...peer,
      pendingSecretSealed: pendingSealed,
      pendingCredentialVersion: nextVersion,
    };

    const nonce = randomBytes(16).toString('base64url');
    const aad = `${identity.installationId}:${peer.peerInstallationId}:${peer.fingerprint}:${nonce}:${nextVersion}`;
    const sealed = sealEnvelope({
      recipientKxPublicKeyB64: peer.kxPublicKey,
      nonce,
      aad,
      plaintext: JSON.stringify({ nextSecret, credentialVersion: nextVersion }),
    });

    await this.peerClient.callTrustedPeer({
      identity,
      peer: stagedPeer,
      method: 'POST',
      path: '/api/v1/connect/peer/rotate',
      body: {
        peerEphemeralPublicKey: sealed.ephemeralPublicKeyB64,
        nonce,
        encryptedPayload: sealed.encryptedPayload,
      },
      timeoutMs: 8_000,
    });

    const updated = await this.db.connectPeer.update({
      where: { id: peer.id },
      data: {
        previousSecretSealed: peer.peerSecretSealed,
        previousSecretExpiresAt: new Date(Date.now() + 120_000),
        peerSecretSealed: pendingSealed,
        credentialVersion: nextVersion,
        pendingSecretSealed: null,
        pendingCredentialVersion: null,
      },
      include: { grants: { select: { userId: true } } },
    });

    await this.recorder.record({
      orgId,
      peerId: updated.id,
      peerInstallationId: updated.peerInstallationId,
      peerName: updated.displayName,
      kind: 'credentials_rotated',
      detail: `Rotated peer credentials to version ${nextVersion}`,
      eventName: 'connect.peer_credentials_rotated',
      eventPayload: {
        peerId: updated.id,
        peerInstallationId: updated.peerInstallationId,
        peerName: updated.displayName,
        credentialVersion: nextVersion,
      },
    });

    return toPeerView(updated);
  }
}
