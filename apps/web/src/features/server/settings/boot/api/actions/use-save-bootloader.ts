// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootloaderConfig } from '@servix/types';
import type { bootloaderSaveSchema } from '@servix/validation';
import type { z } from 'zod';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Default boot entry and/or menu timeout. */
export function useSaveBootloader() {
  return useScopedMutation<z.input<typeof bootloaderSaveSchema>, BootloaderConfig>(
    (serverId, input) =>
      serverAwareApi<BootloaderConfig>(serverId, '/server/boot/bootloader', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'bootloader',
        remoteActionLabel: 'Save bootloader settings',
      }),
    (qc, serverId, cfg) => {
      qc.setQueryData(qk.scoped(serverId, qk.boot.bootloader), cfg);
      return invalidateBoot(qc, serverId);
    },
  );
}
