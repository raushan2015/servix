import { Injectable } from '@nestjs/common';

export interface ActivePeerStream {
  sessionId: string;
  peerId: string;
  scope: string;
  streamType: string;
  close: (code?: number, reason?: string) => void;
}

/**
 * Tracks active peer WebSocket / transfer sessions per peer & scope so any trust revocation
 * or permission reduction terminates affected sessions immediately.
 */
@Injectable()
export class PeerStreamRegistryService {
  private readonly streams = new Map<string, ActivePeerStream>();
  private readonly revokedTicketSessions = new Set<string>();

  register(stream: ActivePeerStream): void {
    this.streams.set(stream.sessionId, stream);
  }

  unregister(sessionId: string): void {
    this.streams.delete(sessionId);
  }

  countForPeer(peerId: string): number {
    let n = 0;
    for (const s of this.streams.values()) {
      if (s.peerId === peerId) n += 1;
    }
    return n;
  }

  terminateByPeer(peerId: string, onlyScopes?: readonly string[]): number {
    const scopeFilter = onlyScopes ? new Set(onlyScopes) : null;
    if (scopeFilter && scopeFilter.size === 0) return 0;
    let closed = 0;
    for (const [sessionId, s] of this.streams.entries()) {
      if (s.peerId !== peerId) continue;
      if (scopeFilter && !scopeFilter.has(s.scope)) continue;
      this.revokedTicketSessions.add(sessionId);
      try {
        s.close(4003, scopeFilter ? 'Required peer permission was reduced or revoked' : 'Peer trust was revoked');
      } catch {
        /* ignore close errors */
      }
      this.streams.delete(sessionId);
      closed += 1;
    }
    return closed;
  }
}
