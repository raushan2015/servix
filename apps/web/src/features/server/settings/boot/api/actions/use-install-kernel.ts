'use client';

import type { kernelInstallSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Install a kernel package with the server's package manager. */
export function useInstallKernel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof kernelInstallSchema>) => withStepUp(() => api<{ output: string }>('/server/boot/kernels/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBoot(qc),
  });
}
