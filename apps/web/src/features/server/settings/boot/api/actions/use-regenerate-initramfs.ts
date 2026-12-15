// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Rebuild the initramfs of every installed kernel. */
export function useRegenerateInitramfs() {
  return useScopedMutation<void, { output: string }>(
    (serverId) =>
      serverAwareApi<{ output: string }>(serverId, '/server/boot/initramfs', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'initramfs',
        remoteActionLabel: 'Regenerate initramfs images',
      }),
    (qc, serverId) => invalidateBoot(qc, serverId),
  );
}
