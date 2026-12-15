// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootloaderConfig } from '@servix/types';
import type { bootloaderContentSchema } from '@servix/validation';
import type { z } from 'zod';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Replace the bootloader configuration file (Edit Configuration). */
export function useWriteBootloaderConfig() {
  return useScopedMutation<z.input<typeof bootloaderContentSchema>, BootloaderConfig>(
    (serverId, input) =>
      serverAwareApi<BootloaderConfig>(serverId, '/server/boot/bootloader/content', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'bootloader',
        remoteActionLabel: 'Write bootloader configuration file',
      }),
    (qc, serverId, cfg) => {
      qc.setQueryData(qk.scoped(serverId, qk.boot.bootloader), cfg);
      return invalidateBoot(qc, serverId);
    },
  );
}
