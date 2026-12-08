'use client';

import type { BootloaderConfig } from '@servix/types';
import type { kernelParamsSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Kernel boot parameters for every kernel or one. */
export function useSetKernelParams() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof kernelParamsSchema>) => withStepUp(() => api<BootloaderConfig>('/server/boot/params', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: (cfg) => {
      qc.setQueryData(qk.boot.bootloader, cfg);
      return invalidateBoot(qc);
    },
  });
}
