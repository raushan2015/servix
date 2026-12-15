// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectDiscoveredServer, ConnectDiscoveryResult } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { MdnsDiscoveryService } from '../discovery/mdns.service.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';

@Injectable()
export class DiscoverServersCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly identityService: ConnectIdentityService,
    private readonly mdns: MdnsDiscoveryService,
  ) {}

  async execute(): Promise<ConnectDiscoveryResult> {
    const orgId = currentOrgId();
    const identity = await this.identityService.ensureIdentity(orgId);
    const scannedAt = new Date().toISOString();

    if (!identity.discoveryEnabled) {
      return {
        enabled: false,
        scannedAt,
        servers: [],
        warning: 'Local network discovery is disabled in Connection Settings.',
      };
    }

    const [{ servers: raw, warning }, peers, requests] = await Promise.all([
      this.mdns.discover(identity.installationId),
      this.db.connectPeer.findMany({ select: { id: true, peerInstallationId: true, trustStatus: true } }),
      this.db.connectRequest.findMany({
        where: { status: { in: ['connecting', 'pending_approval'] }, expiresAt: { gt: new Date() } },
        select: { id: true, peerInstallationId: true, direction: true },
      }),
    ]);

    const peerByInst = new Map(peers.map((p) => [p.peerInstallationId, p]));
    const reqByInst = new Map(requests.map((r) => [r.peerInstallationId, r]));

    const servers: ConnectDiscoveredServer[] = raw.map((item) => {
      const peer = peerByInst.get(item.installationId);
      const req = reqByInst.get(item.installationId);
      const relationshipStatus: ConnectDiscoveredServer['relationshipStatus'] = peer
        ? peer.trustStatus === 'trusted'
          ? 'connected'
          : 'revoked'
        : req
          ? req.direction === 'incoming'
            ? 'pending_incoming'
            : 'pending_outgoing'
          : 'none';
      const primaryIp = item.addresses[0] ?? item.hostname;
      const scheme = item.tls ? 'https' : 'http';
      const portSuffix = (item.tls && item.port === 443) || (!item.tls && item.port === 80) ? '' : `:${item.port}`;

      return {
        installationId: item.installationId,
        displayName: item.displayName,
        hostname: item.hostname,
        addresses: item.addresses,
        primaryUrl: `${scheme}://${primaryIp}${portSuffix}`,
        port: item.port,
        tls: item.tls,
        appVersion: item.appVersion,
        protocolVersion: item.protocolVersion,
        compatible: item.compatible,
        shortFingerprint: item.shortFingerprint,
        relationshipStatus,
        peerId: peer?.id ?? null,
        requestId: req?.id ?? null,
        verified: false,
        discoveredAt: item.discoveredAt,
      };
    });

    return { enabled: true, scannedAt, servers, ...(warning ? { warning } : {}) };
  }
}
