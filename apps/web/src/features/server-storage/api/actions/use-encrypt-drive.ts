// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Erase a free drive and make it an encrypted one, mounted and ready. */
export function useEncryptDrive() {
  return useScopedMutation<
    { device: string; passphrase: string; fsType: 'ext4' | 'xfs' | 'btrfs'; label?: string; mountPoint?: string; autoUnlock: boolean },
    { device: string; mountPoint: string }
  >(
    (serverId, input) =>
      serverAwareApi<{ device: string; mountPoint: string }>(serverId, '/server/storage/encrypted/create', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.device,
        remoteActionLabel: `Encrypt and erase drive ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
