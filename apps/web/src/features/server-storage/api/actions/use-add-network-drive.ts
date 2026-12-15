// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetworkDriveType } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Mount a share of another machine and keep it mounted after a restart. */
export function useAddNetworkDrive() {
  return useScopedMutation<
    { type: NetworkDriveType; server: string; share: string; mountPoint?: string; username?: string; password?: string; readOnly?: boolean },
    { mountPoint: string }
  >(
    (serverId, input) =>
      serverAwareApi<{ mountPoint: string }>(serverId, '/server/storage/network-drives/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.server}:${input.share}`,
        remoteActionLabel: `Mount network share ${input.server}:${input.share}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
