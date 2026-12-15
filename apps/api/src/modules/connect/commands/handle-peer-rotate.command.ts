// Author: RAUSHAN KUMAR CHAUDHARY
import { timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { PeerRotateCredentialsInput } from '@servix/validation';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { openEnvelope } from '../shared/connect-crypto.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';

@Injectable()
export class HandlePeerRotateCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: SecretBox,
    private readonly identityService: ConnectIdentityService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(ctx: AuthenticatedPeerContext, input: PeerRotateCredentialsInput): Promise<{ ok: true; credentialVersion: number }> {
    const nextVersion = ctx.peer.credentialVersion + 1;
    const expectedAadNext = `${ctx.peer.peerInstallationId}:${ctx.identity.installationId}:${ctx.identity.fingerprint}:${input.nonce}:${nextVersion}`;
    const expectedAadSame = `${ctx.peer.peerInstallationId}:${ctx.identity.installationId}:${ctx.identity.fingerprint}:${input.nonce}:${ctx.peer.credentialVersion}`;

    let parsed: { nextSecret: string; credentialVersion: number } | undefined;
    for (const aad of [expectedAadNext, expectedAadSame]) {
      try {
        const plain = openEnvelope({
          recipientKxPrivateKeyPem: this.identityService.unsealKxPrivateKey(ctx.identity),
          senderEphemeralPublicKeyB64: input.peerEphemeralPublicKey,
          nonce: input.nonce,
          aad,
          encryptedPayload: input.encryptedPayload,
        });
        parsed = JSON.parse(plain) as { nextSecret: string; credentialVersion: number };
        break;
      } catch {
        /* try alternate AAD if idempotent retry of current credentialVersion */
      }
    }

    if (!parsed) {
      throw problem(400, 'ROTATE_PAYLOAD_INVALID', 'Could not decrypt rotated credential payload');
    }

    // Idempotent retry support: if this installation already rotated to this version with the exact same secret, confirm cleanly.
    if (parsed.credentialVersion === ctx.peer.credentialVersion && ctx.peer.peerSecretSealed && parsed.nextSecret) {
      const stored = Buffer.from(this.secrets.open(ctx.peer.peerSecretSealed), 'utf8');
      const incoming = Buffer.from(parsed.nextSecret, 'utf8');
      if (stored.length === incoming.length && timingSafeEqual(stored, incoming)) {
        return { ok: true, credentialVersion: ctx.peer.credentialVersion };
      }
    }

    if (!parsed.nextSecret || parsed.credentialVersion !== nextVersion) {
      throw problem(400, 'ROTATE_VERSION_MISMATCH', 'Credential rotation version mismatch');
    }

    await this.prisma.connectPeer.update({
      where: { id: ctx.peer.id },
      data: {
        previousSecretSealed: ctx.peer.peerSecretSealed,
        previousSecretExpiresAt: new Date(Date.now() + 120_000),
        peerSecretSealed: this.secrets.seal(parsed.nextSecret),
        credentialVersion: nextVersion,
        pendingSecretSealed: null,
        pendingCredentialVersion: null,
      },
    });

    await this.recorder.record({
      orgId: ctx.identity.organizationId,
      peerId: ctx.peer.id,
      peerInstallationId: ctx.peer.peerInstallationId,
      peerName: ctx.peer.displayName,
      kind: 'credentials_rotated',
      detail: `${ctx.peer.displayName} rotated shared credentials to version ${nextVersion}`,
      eventName: 'connect.peer_credentials_rotated',
      eventPayload: {
        peerId: ctx.peer.id,
        peerInstallationId: ctx.peer.peerInstallationId,
        peerName: ctx.peer.displayName,
        credentialVersion: nextVersion,
      },
    });

    return { ok: true, credentialVersion: nextVersion };
  }
}
