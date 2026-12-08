'use client';

import type { BootloaderConfig } from '@servix/types';
import type { bootloaderSaveSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Default boot entry and/or menu timeout. */
export function useSaveBootloader() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof bootloaderSaveSchema>) => withStepUp(() => api<BootloaderConfig>('/server/boot/bootloader', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: (cfg) => {
      qc.setQueryData(qk.boot.bootloader, cfg);
      return invalidateBoot(qc);
    },
  });
}
