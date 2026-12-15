// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type {
  ComputeAggregatePoolView,
  ComputeCapacityBreakdown,
  ComputeContributionMode,
  ComputeNodeHardwareInventory,
  ComputeNodeSummary,
  ComputeProtectionState,
  ConnectRoleLabel,
} from '@servix/types';
import { currentOrgId } from '../../../../core/context/request-context.js';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { TENANT_DB, type TenantDb } from '../../../../core/database/tenant-db.js';
import { ConnectIdentityService } from '../../../connect/shared/connect-identity.service.js';
import { SyncPeerComputeCapacityCommand } from '../../peer/commands/sync-peer-capacity.command.js';
import { buildAggregatePool } from '../../shared/compute-calculator.js';
import { ComputePolicyService } from '../../shared/compute-policy.service.js';

@Injectable()
export class GetComputePoolQuery {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly policyService: ComputePolicyService,
    private readonly syncPeer: SyncPeerComputeCapacityCommand,
  ) {}

  async run(opts?: { refreshPeers?: boolean }): Promise<ComputeAggregatePoolView> {
    return this.runForOrg(currentOrgId(), opts);
  }

  async runForOrg(orgId: string, opts?: { refreshPeers?: boolean }): Promise<ComputeAggregatePoolView> {
    const identity = await this.identityService.ensureIdentity(orgId);
    const localAdv = await this.policyService.refreshLocalSnapshot(orgId);

    const peers = await this.prisma.connectPeer.findMany({
      where: { organizationId: orgId, trustStatus: 'trusted' },
      orderBy: { displayName: 'asc' },
    });

    if (opts?.refreshPeers !== false) {
      const eligiblePeers = peers.filter(
        (p) =>
          p.availabilityStatus === 'online' &&
          (p.outboundPermissions.includes('compute:capacity:read') || p.outboundPermissions.includes('compute:inventory:read')),
      );
      await Promise.allSettled(
        eligiblePeers.map((p) => this.syncPeer.syncOne(identity, p)),
      );
    }

    const [inventories, snapshots] = await Promise.all([
      this.prisma.computeNodeInventory.findMany({ where: { organizationId: orgId } }),
      this.prisma.computeCapacitySnapshot.findMany({ where: { organizationId: orgId } }),
    ]);

    const invByInstall = new Map(inventories.map((i) => [i.installationId, i]));
    const snapByInstall = new Map(snapshots.map((s) => [s.installationId, s]));
    const now = new Date();

    const localSummary: ComputeNodeSummary = {
      installationId: identity.installationId,
      peerId: null,
      isLocal: true,
      serverName: identity.displayName,
      roleLabel: (identity.roleLabel as ConnectRoleLabel | null) ?? null,
      customRoleLabel: identity.customRoleLabel,
      connectionState: 'local',
      contributionEnabled: localAdv.contributionEnabled,
      contributionMode: localAdv.contributionMode,
      protectionState: localAdv.protectionState,
      policyRevision: localAdv.policyRevision,
      snapshotSequence: localAdv.snapshotSequence,
      lastUpdatedAt: localAdv.snapshotTimestamp,
      stale: false,
      inventory: localAdv.inventory,
      capacity: localAdv.capacity,
      enforcementSupported: localAdv.enforcementCapabilities.cgroupsVersion === 'v2',
      reasonCodes: localAdv.reasonCodes,
    };

    const peerSummaries: ComputeNodeSummary[] = peers.map((peer) => {
      const hasScope =
        peer.outboundPermissions.includes('compute:capacity:read') ||
        peer.outboundPermissions.includes('compute:inventory:read');
      const invRow = invByInstall.get(peer.peerInstallationId);
      const snapRow = snapByInstall.get(peer.peerInstallationId);
      const stale = !snapRow || snapRow.expiresAt <= now || peer.availabilityStatus !== 'online';
      const inv = (invRow?.inventory as unknown as ComputeNodeHardwareInventory | undefined) ?? null;
      const cap = (snapRow?.capacity as unknown as ComputeCapacityBreakdown | undefined) ?? null;

      let connectionState: ComputeNodeSummary['connectionState'] = 'offline';
      if (!hasScope) connectionState = 'unauthorized';
      else if (peer.availabilityStatus !== 'online') connectionState = 'offline';
      else if (stale) connectionState = 'stale';
      else connectionState = 'online';

      return {
        installationId: peer.peerInstallationId,
        peerId: peer.id,
        isLocal: false,
        serverName: peer.displayName,
        roleLabel: (peer.roleLabel as ConnectRoleLabel | null) ?? null,
        customRoleLabel: peer.customRoleLabel,
        connectionState,
        contributionEnabled: snapRow?.contributionEnabled ?? false,
        contributionMode: ((snapRow?.contributionMode as ComputeContributionMode) ?? 'disabled'),
        protectionState: ((snapRow?.protectionState as ComputeProtectionState) ?? 'disabled'),
        policyRevision: snapRow?.policyRevision ?? 0,
        snapshotSequence: snapRow?.snapshotSequence ?? 0,
        lastUpdatedAt: snapRow?.snapshotTimestamp.toISOString() ?? null,
        stale,
        inventory: hasScope ? inv : null,
        capacity: hasScope && !stale ? cap : null,
        enforcementSupported: inv?.capabilities.cgroupsVersion === 'v2',
        reasonCodes: !hasScope
          ? ['PEER_NOT_AUTHORIZED']
          : peer.availabilityStatus !== 'online'
            ? ['NODE_OFFLINE']
            : stale
              ? ['TELEMETRY_STALE']
              : ((snapRow?.reasonCodes ?? []) as ComputeNodeSummary['reasonCodes']),
      };
    });

    return buildAggregatePool(identity.installationId, [localSummary, ...peerSummaries]);
  }
}
