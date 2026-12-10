import { Inject, Injectable } from '@nestjs/common';
import type { ConnectPeerView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { notFound } from '../../../core/errors/problem.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toPeerView } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';

@Injectable()
export class RevokePeerCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  async execute(id: string): Promise<ConnectPeerView> {
    const orgId = currentOrgId();
    const peer = await this.db.connectPeer.findFirst({ where: { id } });
    if (!peer) throw notFound('Connected server not found');

    // Keep an in-memory snapshot solely to deliver best-effort revocation notice after local trust is wiped.
    const peerSnapshot = { ...peer };
    const identity = await this.identityService.ensureIdentity(orgId);

    // Revoke locally and erase stored peer secrets immediately before touching the network.
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.connectPeerGrant.deleteMany({ where: { peerId: peer.id } });
      return tx.connectPeer.update({
        where: { id: peer.id },
        data: {
          trustStatus: 'revoked',
          availabilityStatus: 'offline',
          revokedAt: new Date(),
          peerSecretSealed: null,
          pendingSecretSealed: null,
          pendingCredentialVersion: null,
          previousSecretSealed: null,
          previousSecretExpiresAt: null,
          lastError: 'Connection revoked locally',
        },
        include: { grants: { select: { userId: true } } },
      });
    });

    await this.recorder.record({
      orgId,
      peerId: updated.id,
      peerInstallationId: updated.peerInstallationId,
      peerName: updated.displayName,
      kind: 'peer_revoked',
      detail: `Revoked trust relationship with ${updated.displayName}`,
      eventName: 'connect.peer_revoked',
      eventPayload: {
        peerId: updated.id,
        peerInstallationId: updated.peerInstallationId,
        peerName: updated.displayName,
        reason: 'Revoked by administrator',
      },
    });

    if (peerSnapshot.trustStatus === 'trusted' && peerSnapshot.peerSecretSealed) {
      await this.peerClient
        .callTrustedPeer({
          identity,
          peer: peerSnapshot,
          method: 'POST',
          path: '/api/v1/connect/peer/revoke',
          body: { reason: 'Revoked by administrator' },
          timeoutMs: 3_000,
        })
        .catch(() => undefined);
    }

    return toPeerView(updated);
  }
}
