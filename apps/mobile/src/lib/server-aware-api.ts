import type { RemoteCapabilityName } from '@servix/types';
import { serverApi } from './api';
import { qs } from './query-keys';

export function scopedServerId(serverId: string, activePeerId: string | null): string {
  return activePeerId ? `${serverId}::peer:${activePeerId}` : serverId;
}

/**
 * Routes requests either to the connected local Servix server (`activePeerId === null`)
 * or through Servix Connect's allowlisted remote capability endpoint (`activePeerId !== null`).
 * Never falls back to local data when a remote peer is selected.
 */
export function peerAwareServerApi<T>(
  serverId: string,
  activePeerId: string | null,
  localPath: string,
  remote?: { capability: RemoteCapabilityName; window?: string; limit?: number },
): Promise<T> {
  if (!activePeerId) {
    return serverApi<T>(serverId, localPath);
  }
  if (!remote) {
    return Promise.reject(new Error('This capability is not available for remote servers'));
  }
  const query = qs({
    capability: remote.capability,
    window: remote.window,
    limit: remote.limit,
  });
  return serverApi<T>(
    serverId,
    `/connect/peers/${encodeURIComponent(activePeerId)}/remote${query}`,
  );
}
