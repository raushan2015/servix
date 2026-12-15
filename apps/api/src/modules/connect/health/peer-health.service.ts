// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer } from '@servix/database';
import { ENV, type Env } from '../../../config/env.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { ConnectEventRecorder } from '../shared/connect-event-recorder.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { isProtocolCompatible } from '../shared/connect-mapper.js';
import { PeerClientService } from '../shared/peer-client.service.js';

const BASE_BACKOFF_MS = 30_000;
const MAX_BACKOFF_MS = 15 * 60_000;
const TICK_MS = 10_000;

@Injectable()
export class PeerHealthService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('ServixConnectHealth');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly recorder: ConnectEventRecorder,
  ) {}

  onApplicationBootstrap() {
    if (this.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private nextBackoffMs(failures: number): number {
    const exp = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, Math.max(0, failures - 1)));
    const jitter = Math.floor(Math.random() * Math.min(10_000, exp * 0.2));
    return exp + jitter;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      // Expire overdue pending requests cleanly.
      await this.prisma.connectRequest.updateMany({
        where: { status: { in: ['connecting', 'pending_approval'] }, expiresAt: { lte: now } },
        data: { status: 'expired', respondedAt: now },
      });

      const identity = await this.identityService.getHostIdentity();
      if (!identity) return;

      const peers = await this.prisma.connectPeer.findMany({
        where: { organizationId: identity.organizationId, trustStatus: 'trusted' },
      });

      const intervalMs = Math.max(10_000, identity.heartbeatIntervalSec * 1000);
      for (const peer of peers) {
        if (peer.nextRetryAt && peer.nextRetryAt > now) continue;
        if (peer.availabilityStatus === 'online' && peer.lastSeenAt && now.getTime() - peer.lastSeenAt.getTime() < intervalMs) {
          continue;
        }
        await this.checkPeer(identity, peer).catch((err) => {
          this.log.debug(`Health check failed for ${peer.displayName}: ${String(err)}`);
        });
      }
    } finally {
      this.running = false;
    }
  }

  async checkPeer(identity: ConnectIdentity, peer: ConnectPeer): Promise<ConnectPeer> {
    if (peer.trustStatus !== 'trusted') return peer;
    const now = new Date();

    try {
      const { data, latencyMs } = await this.peerClient.callTrustedPeer<{
        installationId: string;
        fingerprint: string;
        appVersion: string;
        protocolVersion: string;
        capabilities: string[];
        grantedScopes?: string[];
      }>({
        identity,
        peer,
        method: 'POST',
        path: '/api/v1/connect/peer/heartbeat',
        body: { timestamp: now.toISOString() },
        timeoutMs: 6_000,
      });

      if (data.installationId !== peer.peerInstallationId || data.fingerprint !== peer.fingerprint) {
        const updated = await this.prisma.connectPeer.update({
          where: { id: peer.id },
          data: {
            availabilityStatus: 'auth_failed',
            lastError: 'Remote server cryptographic identity mismatch',
            consecutiveFailures: peer.consecutiveFailures + 1,
            nextRetryAt: new Date(now.getTime() + this.nextBackoffMs(peer.consecutiveFailures + 1)),
          },
        });
        await this.recorder.record({
          orgId: identity.organizationId,
          peerId: peer.id,
          peerInstallationId: peer.peerInstallationId,
          peerName: peer.displayName,
          kind: 'auth_failed',
          detail: 'Remote server cryptographic identity mismatch on reconnect',
          eventName: 'connect.auth_failed',
          eventPayload: { peerInstallationId: peer.peerInstallationId, peerName: peer.displayName, reason: 'Identity mismatch' },
        });
        return updated;
      }

      const compatible = isProtocolCompatible(data.protocolVersion);
      const nextStatus = compatible ? 'online' : 'incompatible';
      const wasOffline = peer.availabilityStatus !== 'online';

      const updated = await this.prisma.connectPeer.update({
        where: { id: peer.id },
        data: {
          availabilityStatus: nextStatus,
          appVersion: data.appVersion,
          protocolVersion: data.protocolVersion,
          capabilities: data.capabilities,
          ...(Array.isArray(data.grantedScopes) ? { outboundPermissions: data.grantedScopes } : {}),
          lastSeenAt: now,
          lastLatencyMs: latencyMs,
          lastError: compatible ? null : `Incompatible protocol version ${data.protocolVersion}`,
          consecutiveFailures: 0,
          nextRetryAt: new Date(now.getTime() + Math.max(10_000, identity.heartbeatIntervalSec * 1000)),
        },
      });

      if (wasOffline && compatible) {
        await this.recorder.record({
          orgId: identity.organizationId,
          peerId: peer.id,
          peerInstallationId: peer.peerInstallationId,
          peerName: peer.displayName,
          kind: 'peer_reconnected',
          detail: `Connected (${latencyMs} ms)`,
          eventName: 'connect.peer_reconnected',
          eventPayload: { peerId: peer.id, peerInstallationId: peer.peerInstallationId, peerName: peer.displayName },
        });
      }
      if (!compatible && peer.availabilityStatus !== 'incompatible') {
        await this.recorder.record({
          orgId: identity.organizationId,
          peerId: peer.id,
          peerInstallationId: peer.peerInstallationId,
          peerName: peer.displayName,
          kind: 'protocol_incompatible',
          detail: `Peer protocol ${data.protocolVersion} is incompatible`,
          eventName: 'connect.protocol_incompatible',
          eventPayload: { peerInstallationId: peer.peerInstallationId, peerName: peer.displayName, peerVersion: data.protocolVersion },
        });
      }
      return updated;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Peer unreachable';
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
      const revokedRemotely = code === 'PEER_REVOKED';
      const authFailed = code === 'PEER_SIGNATURE_INVALID' || code === 'PEER_CREDENTIAL_INVALID' || code === 'PEER_IDENTITY_INVALID';
      const failures = peer.consecutiveFailures + 1;
      const availabilityStatus = revokedRemotely
        ? 'error'
        : authFailed
          ? 'auth_failed'
          : failures >= 2
            ? 'offline'
            : 'reconnecting';

      const updated = await this.prisma.connectPeer.update({
        where: { id: peer.id },
        data: {
          availabilityStatus,
          consecutiveFailures: failures,
          lastError: msg.slice(0, 400),
          nextRetryAt: new Date(now.getTime() + this.nextBackoffMs(failures)),
        },
      });

      // Debounce disconnect notifications: record only when crossing into sustained offline (2nd failure).
      if (failures === 2 && !authFailed && !revokedRemotely) {
        await this.recorder.record({
          orgId: identity.organizationId,
          peerId: peer.id,
          peerInstallationId: peer.peerInstallationId,
          peerName: peer.displayName,
          kind: 'peer_disconnected',
          detail: msg.slice(0, 300),
          eventName: 'connect.peer_disconnected',
          eventPayload: { peerId: peer.id, peerInstallationId: peer.peerInstallationId, peerName: peer.displayName, reason: msg.slice(0, 200) },
        });
      } else if (authFailed) {
        await this.recorder.record({
          orgId: identity.organizationId,
          peerId: peer.id,
          peerInstallationId: peer.peerInstallationId,
          peerName: peer.displayName,
          kind: 'auth_failed',
          detail: msg.slice(0, 300),
          eventName: 'connect.auth_failed',
          eventPayload: { peerInstallationId: peer.peerInstallationId, peerName: peer.displayName, reason: msg.slice(0, 200) },
        });
      }
      return updated;
    }
  }
}
