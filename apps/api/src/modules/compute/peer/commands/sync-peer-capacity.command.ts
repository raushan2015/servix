// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer } from '@servix/database';
import type { ComputeCapacityAdvertisement } from '@servix/types';
import { PrismaService } from '../../../../core/database/prisma.service.js';
import { PeerClientService } from '../../../connect/shared/peer-client.service.js';
import { ComputeNetworkMonitorService } from '../../scheduler/network-monitor.service.js';

const MAX_CLOCK_SKEW_MS = 120_000;

export interface PeerCooperationQueueAdvertisement {
  overloaded: boolean;
  stealableQueuedCount: number;
  oldestQueueWaitSec: number;
  updatedAtMs: number;
}

@Injectable()
export class SyncPeerComputeCapacityCommand {
  private readonly peerQueues = new Map<string, PeerCooperationQueueAdvertisement>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly peerClient: PeerClientService,
    private readonly networkMonitor: ComputeNetworkMonitorService,
  ) {}

  getPeerQueueStatus(installationId: string): PeerCooperationQueueAdvertisement | null {
    const entry = this.peerQueues.get(installationId);
    if (!entry || Date.now() - entry.updatedAtMs > 120_000) return null;
    return entry;
  }

  async syncOne(identity: ConnectIdentity, peer: ConnectPeer): Promise<ComputeCapacityAdvertisement | null> {
    if (peer.trustStatus !== 'trusted') return null;
    if (
      !peer.outboundPermissions.includes('compute:capacity:read') &&
      !peer.outboundPermissions.includes('compute:inventory:read')
    ) {
      return null;
    }

    const started = performance.now();
    try {
      const { data } = await this.peerClient.callTrustedPeer<ComputeCapacityAdvertisement>({
        identity,
        peer,
        method: 'POST',
        path: '/api/v1/connect/peer/compute/capacity',
        body: { requestedAt: new Date().toISOString() },
        timeoutMs: 6_000,
      });

      this.networkMonitor.recordTransferMeasurement(peer, {
        success: Boolean(data),
        rttMs: Math.round((performance.now() - started) * 10) / 10,
        source: 'probe',
      });

      if (!data || data.installationId !== peer.peerInstallationId) {
        return null;
      }

      if (data.cooperationStatus) {
        this.peerQueues.set(peer.peerInstallationId, {
          overloaded: data.cooperationStatus.overloaded,
          stealableQueuedCount: data.cooperationStatus.stealableQueuedCount,
          oldestQueueWaitSec: data.cooperationStatus.oldestQueueWaitSec,
          updatedAtMs: Date.now(),
        });
      }

      const snapTsMs = Date.parse(data.snapshotTimestamp);
      if (!Number.isFinite(snapTsMs) || Math.abs(Date.now() - snapTsMs) > MAX_CLOCK_SKEW_MS) {
        return null;
      }

      const existing = await this.prisma.computeCapacitySnapshot.findUnique({
        where: {
          organizationId_installationId: {
            organizationId: identity.organizationId,
            installationId: peer.peerInstallationId,
          },
        },
      });

      // Handle out-of-order snapshots while gracefully tolerating peer restarts (newer timestamp > existing + 5s)
      if (
        existing &&
        data.snapshotSequence <= existing.snapshotSequence &&
        snapTsMs <= existing.snapshotTimestamp.getTime() + 5_000
      ) {
        return null;
      }

      const ttlSec = Math.min(300, Math.max(10, data.ttlSec || 60));
      const expiresAt = new Date(Date.now() + ttlSec * 1000);

      await this.prisma.computeNodeInventory.upsert({
        where: {
          organizationId_installationId: {
            organizationId: identity.organizationId,
            installationId: peer.peerInstallationId,
          },
        },
        update: {
          isLocal: false,
          serverName: peer.displayName,
          osName: data.inventory.osName,
          kernelVersion: data.inventory.kernelVersion,
          arch: data.inventory.arch,
          servixVersion: data.inventory.servixVersion,
          computeProtocolVersion: data.computeProtocolVersion,
          inventory: JSON.parse(JSON.stringify(data.inventory)),
          capabilities: JSON.parse(JSON.stringify(data.enforcementCapabilities)),
          telemetryComplete: data.inventory.telemetryComplete,
          collectedAt: new Date(data.inventory.collectedAt),
        },
        create: {
          organizationId: identity.organizationId,
          installationId: peer.peerInstallationId,
          isLocal: false,
          serverName: peer.displayName,
          osName: data.inventory.osName,
          kernelVersion: data.inventory.kernelVersion,
          arch: data.inventory.arch,
          servixVersion: data.inventory.servixVersion,
          computeProtocolVersion: data.computeProtocolVersion,
          inventory: JSON.parse(JSON.stringify(data.inventory)),
          capabilities: JSON.parse(JSON.stringify(data.enforcementCapabilities)),
          telemetryComplete: data.inventory.telemetryComplete,
          collectedAt: new Date(data.inventory.collectedAt),
        },
      });

      await this.prisma.computeCapacitySnapshot.upsert({
        where: {
          organizationId_installationId: {
            organizationId: identity.organizationId,
            installationId: peer.peerInstallationId,
          },
        },
        update: {
          isLocal: false,
          snapshotSequence: data.snapshotSequence,
          snapshotTimestamp: new Date(snapTsMs),
          ttlSec,
          expiresAt,
          policyRevision: data.policyRevision,
          contributionEnabled: data.contributionEnabled,
          contributionMode: data.contributionMode,
          protectionState: data.protectionState,
          capacity: JSON.parse(JSON.stringify(data.capacity)),
          supportedRuntimes: data.supportedRuntimes,
          reasonCodes: data.reasonCodes,
        },
        create: {
          organizationId: identity.organizationId,
          installationId: peer.peerInstallationId,
          isLocal: false,
          snapshotSequence: data.snapshotSequence,
          snapshotTimestamp: new Date(snapTsMs),
          ttlSec,
          expiresAt,
          policyRevision: data.policyRevision,
          contributionEnabled: data.contributionEnabled,
          contributionMode: data.contributionMode,
          protectionState: data.protectionState,
          capacity: JSON.parse(JSON.stringify(data.capacity)),
          supportedRuntimes: data.supportedRuntimes,
          reasonCodes: data.reasonCodes,
        },
      });

      return data;
    } catch {
      this.networkMonitor.recordTransferMeasurement(peer, { success: false, source: 'probe' });
      return null;
    }
  }
}
