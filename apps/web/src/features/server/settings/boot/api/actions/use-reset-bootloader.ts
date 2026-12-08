'use client';

import type { BootloaderConfig } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Restore the bootloader file from before Servix changed it. */
export function useResetBootloader() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<BootloaderConfig>('/server/boot/bootloader/reset', { method: 'POST', body: '{}' })),
    onSuccess: (cfg) => {
      qc.setQueryData(qk.boot.bootloader, cfg);
      return invalidateBoot(qc);
    },
  });
}
