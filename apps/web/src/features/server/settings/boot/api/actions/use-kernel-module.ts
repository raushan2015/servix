'use client';

import type { kernelModuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Load or unload a kernel module. */
export function useKernelModule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof kernelModuleSchema>) => withStepUp(() => api<{ ok: true }>('/server/boot/modules', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBoot(qc),
  });
}
