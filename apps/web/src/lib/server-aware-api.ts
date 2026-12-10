import type { RemoteCapabilityName } from '@servix/types';
import { api } from './api';
import { qs } from './query-keys';

/**
 * Server-aware request router (frontend).
 * - 'local' executes against the standard local API path.
 * - Any remote peer ID executes ONLY against `/connect/peers/:id/remote` with an explicit allowlisted capability.
 * Never falls back to local data when a remote request fails.
 */
export function serverAwareApi<T>(
  activeServerId: string,
  localPath: string,
  remote?: { capability: RemoteCapabilityName; window?: string; limit?: number },
): Promise<T> {
  if (activeServerId === 'local') {
    return api<T>(localPath);
  }
  if (!remote) {
    return Promise.reject(new Error('This capability is not available for remote servers'));
  }
  const query = qs({
    capability: remote.capability,
    window: remote.window,
    limit: remote.limit,
  });
  return api<T>(`/connect/peers/${encodeURIComponent(activeServerId)}/remote${query}`);
}
