// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectPeerView } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { conflict, notFound } from '../../../core/errors/problem.js';
import { PeerHealthService } from '../health/peer-health.service.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { toPeerView } from '../shared/connect-mapper.js';

@Injectable()
export class ReconnectPeerCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly peerHealth: PeerHealthService,
  ) {}

  async execute(id: string): Promise<ConnectPeerView> {
    const peer = await this.db.connectPeer.findFirst({ where: { id } });
    if (!peer) throw notFound('Connected server not found');
    if (peer.trustStatus !== 'trusted') {
      throw conflict('PEER_REVOKED', 'Revoked servers cannot reconnect; send a new connection request');
    }
    const identity = await this.identityService.ensureIdentity(currentOrgId());
    await this.peerHealth.checkPeer(identity, peer);
    const reloaded = await this.db.connectPeer.findFirst({
      where: { id: peer.id },
      include: {
        grants: { select: { userId: true } },
        delegatedUser: { select: { id: true, email: true, name: true } },
      },
    });
    return toPeerView(reloaded ?? peer);
  }
}
