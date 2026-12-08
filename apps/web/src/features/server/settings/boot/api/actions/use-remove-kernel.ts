'use client';

import type { kernelRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Remove an installed kernel (never the running one). */
export function useRemoveKernel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof kernelRemoveSchema>) => withStepUp(() => api<{ output: string }>('/server/boot/kernels/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBoot(qc),
  });
}
