// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, Logger } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer } from '@servix/database';
import type { ComputeNetworkConfidence, ComputePeerConnectionClass, ComputePeerNetworkMetricsView } from '@servix/types';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { PeerClientService } from '../../connect/shared/peer-client.service.js';

interface LinkSampleState {
  peerId: string;
  peerInstallationId: string;
  displayName: string;
  connectionClass: ComputePeerConnectionClass;
  rttMs: number | null;
  jitterMs: number | null;
  throughputBytesPerSec: number | null;
  measurementSource: 'measured' | 'probe' | 'unavailable';
  recentRtts: number[];
  recentOutcomes: boolean[];
  lastProbeAtMs: number;
  lastMeasuredAtMs: number | null;
  lastTransferMeasuredAtMs: number | null;
}

const MAX_WINDOW = 16;
const PROBE_COOLDOWN_MS = 45_000;
const PROBE_PAYLOAD_BYTES = 16 * 1024;
export const NETWORK_MEASURED_TTL_MS = 120_000;
export const NETWORK_HISTORICAL_TTL_MS = 900_000;

export function classifyPeerAddress(address: string): ComputePeerConnectionClass {
  let host = address;
  try {
    host = new URL(address).hostname.toLowerCase();
  } catch {
    host = address.toLowerCase();
  }
  if (!host) return 'unknown';
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return 'loopback';

  // Tailscale / CGNAT (100.64.0.0/10) or common VPN DNS suffixes
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    if (a === 127) return 'loopback';
    if (a === 100 && b >= 64 && b <= 127) return 'vpn';
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return 'lan';
    return 'internet';
  }
  if (host.endsWith('.ts.net') || host.endsWith('.wg')) return 'vpn';
  if (host.endsWith('.local') || host.endsWith('.lan') || !host.includes('.')) return 'lan';
  if (host.startsWith('fc') || host.startsWith('fd')) return 'lan';
  return 'internet';
}

/**
 * Lightweight, bounded peer-to-peer network condition tracker.
 * Combines real RPC / artifact transfer measurements with rate-limited 16 KiB Servix Connect echo probes.
 */
@Injectable()
export class ComputeNetworkMonitorService {
  private readonly log = new Logger('ServixComputeNetwork');
  private readonly peers = new Map<string, LinkSampleState>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly peerClient: PeerClientService,
  ) {}

  private ensureState(peer: Pick<ConnectPeer, 'id' | 'peerInstallationId' | 'displayName' | 'primaryAddress' | 'lastLatencyMs'>): LinkSampleState {
    const existing = this.peers.get(peer.peerInstallationId);
    const connectionClass = classifyPeerAddress(peer.primaryAddress);
    if (existing) {
      existing.peerId = peer.id;
      existing.displayName = peer.displayName;
      existing.connectionClass = connectionClass;
      return existing;
    }
    const created: LinkSampleState = {
      peerId: peer.id,
      peerInstallationId: peer.peerInstallationId,
      displayName: peer.displayName,
      connectionClass,
      rttMs: peer.lastLatencyMs ?? null,
      jitterMs: null,
      throughputBytesPerSec: null,
      measurementSource: peer.lastLatencyMs != null ? 'probe' : 'unavailable',
      recentRtts: peer.lastLatencyMs != null ? [peer.lastLatencyMs] : [],
      recentOutcomes: [],
      lastProbeAtMs: 0,
      lastMeasuredAtMs: peer.lastLatencyMs != null ? Date.now() : null,
      lastTransferMeasuredAtMs: null,
    };
    this.peers.set(peer.peerInstallationId, created);
    return created;
  }

  recordTransferMeasurement(
    peer: Pick<ConnectPeer, 'id' | 'peerInstallationId' | 'displayName' | 'primaryAddress' | 'lastLatencyMs'>,
    sample: { success: boolean; rttMs?: number; bytes?: number; durationMs?: number; source?: 'measured' | 'probe' },
  ): void {
    const st = this.ensureState(peer);
    st.recentOutcomes.push(sample.success);
    if (st.recentOutcomes.length > MAX_WINDOW) st.recentOutcomes.shift();

    if (sample.rttMs != null && Number.isFinite(sample.rttMs) && sample.rttMs >= 0) {
      st.recentRtts.push(sample.rttMs);
      if (st.recentRtts.length > MAX_WINDOW) st.recentRtts.shift();
      st.rttMs = st.rttMs == null ? sample.rttMs : Math.round((st.rttMs * 0.7 + sample.rttMs * 0.3) * 10) / 10;
      if (st.recentRtts.length >= 2) {
        const mean = st.recentRtts.reduce((a, b) => a + b, 0) / st.recentRtts.length;
        const variance = st.recentRtts.reduce((s, v) => s + Math.abs(v - mean), 0) / st.recentRtts.length;
        st.jitterMs = Math.round(variance * 10) / 10;
      }
    }

    if (sample.success && sample.bytes != null && sample.bytes >= 4096 && sample.durationMs != null && sample.durationMs > 0) {
      const bps = Math.max(1024, Math.round((sample.bytes / sample.durationMs) * 1000));
      if (sample.source === 'probe' && st.measurementSource === 'measured' && st.lastTransferMeasuredAtMs != null &&
          Date.now() - st.lastTransferMeasuredAtMs <= NETWORK_HISTORICAL_TTL_MS) return;
      st.throughputBytesPerSec = st.throughputBytesPerSec == null || st.measurementSource !== (sample.source ?? 'measured')
        ? bps : Math.round(st.throughputBytesPerSec * 0.65 + bps * 0.35);
      st.measurementSource = sample.source ?? 'measured';
      st.lastTransferMeasuredAtMs = Date.now();
    } else if (sample.success && st.measurementSource === 'unavailable') {
      st.measurementSource = sample.source ?? 'probe';
    }
    if (sample.success || st.lastMeasuredAtMs == null) {
      st.lastMeasuredAtMs = Date.now();
    }
  }

  /** Run a bounded 16 KiB echo probe at most once per 45s per peer when fresh transfer measurements are absent. */
  async maybeProbePeer(identity: ConnectIdentity, peer: ConnectPeer, force = false): Promise<ComputePeerNetworkMetricsView> {
    const st = this.ensureState(peer);
    const now = Date.now();
    if (!force && now - st.lastProbeAtMs < PROBE_COOLDOWN_MS) {
      return this.toView(st);
    }
    st.lastProbeAtMs = now;
    try {
      const payload = 's'.repeat(PROBE_PAYLOAD_BYTES);
      const started = performance.now();
      const res = await this.peerClient.callTrustedPeer<{ echoBytes: number }>({
        identity,
        peer,
        method: 'POST',
        path: '/api/v1/connect/peer/compute/probe',
        body: { payload },
        timeoutMs: 4_000,
      });
      const elapsedMs = Math.max(0.5, performance.now() - started);
      this.recordTransferMeasurement(peer, {
        success: res.data?.echoBytes === PROBE_PAYLOAD_BYTES,
        rttMs: Math.round(elapsedMs * 10) / 10,
        bytes: PROBE_PAYLOAD_BYTES,
        durationMs: elapsedMs,
        source: 'probe',
      });
    } catch {
      this.recordTransferMeasurement(peer, { success: false, source: 'probe' });
      this.log.debug(`Lightweight probe failed for peer ${peer.displayName}`);
    }
    return this.toView(st);
  }

  getPeerMetrics(peer: Pick<ConnectPeer, 'id' | 'peerInstallationId' | 'displayName' | 'primaryAddress' | 'lastLatencyMs'>): ComputePeerNetworkMetricsView {
    return this.toView(this.ensureState(peer));
  }

  async listMetricsForOrg(orgId: string): Promise<ComputePeerNetworkMetricsView[]> {
    const peers = await this.prisma.connectPeer.findMany({
      where: { organizationId: orgId, trustStatus: 'trusted' },
      orderBy: { displayName: 'asc' },
    });
    return peers.map((p) => this.getPeerMetrics(p));
  }

  private toView(st: LinkSampleState): ComputePeerNetworkMetricsView {
    // Failed RPCs include application errors. We have no transport-level packet counters.
    const noSuccessfulCalls = st.recentOutcomes.length > 0 && !st.recentOutcomes.some(Boolean);
    const now = Date.now();
    const refTs = st.lastTransferMeasuredAtMs ?? st.lastMeasuredAtMs;
    const sampleAgeMs = refTs != null ? Math.max(0, now - refTs) : null;
    let networkConfidence: ComputeNetworkConfidence = 'unknown';
    if (st.throughputBytesPerSec != null && st.lastTransferMeasuredAtMs != null && sampleAgeMs != null) {
      if (st.measurementSource === 'probe') {
        networkConfidence = sampleAgeMs <= NETWORK_MEASURED_TTL_MS ? 'estimated' : 'unknown';
      } else if (sampleAgeMs <= NETWORK_MEASURED_TTL_MS) {
        networkConfidence = 'measured';
      } else if (sampleAgeMs <= NETWORK_HISTORICAL_TTL_MS) {
        networkConfidence = 'historical';
      } else {
        networkConfidence = 'estimated';
      }
    } else if (st.rttMs != null && st.measurementSource !== 'unavailable') {
      networkConfidence = 'estimated';
    }
    if (noSuccessfulCalls) {
      networkConfidence = 'unknown';
    }
    return {
      peerId: st.peerId,
      peerInstallationId: st.peerInstallationId,
      displayName: st.displayName,
      connectionClass: st.connectionClass,
      rttMs: st.rttMs,
      jitterMs: st.jitterMs,
      packetLossPct: null,
      throughputBytesPerSec: st.throughputBytesPerSec,
      measurementSource: st.measurementSource,
      networkConfidence,
      sampleAgeMs,
      measuredAt: st.lastMeasuredAtMs ? new Date(st.lastMeasuredAtMs).toISOString() : null,
    };
  }
}
