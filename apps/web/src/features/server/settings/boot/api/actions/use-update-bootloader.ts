// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Regenerate the boot menu (update-grub). */
export function useUpdateBootloader() {
  return useScopedMutation<void, { output: string }>(
    (serverId) =>
      serverAwareApi<{ output: string }>(serverId, '/server/boot/bootloader/update', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'bootloader',
        remoteActionLabel: 'Regenerate boot menu',
      }),
    (qc, serverId) => invalidateBoot(qc, serverId),
  );
}
