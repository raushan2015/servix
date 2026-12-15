// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootloaderConfig } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Restore the bootloader file from before Servix changed it. */
export function useResetBootloader() {
  return useScopedMutation<void, BootloaderConfig>(
    (serverId) =>
      serverAwareApi<BootloaderConfig>(serverId, '/server/boot/bootloader/reset', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'bootloader',
        remoteActionLabel: 'Reset bootloader configuration',
      }),
    (qc, serverId, cfg) => {
      qc.setQueryData(qk.scoped(serverId, qk.boot.bootloader), cfg);
      return invalidateBoot(qc, serverId);
    },
  );
}
