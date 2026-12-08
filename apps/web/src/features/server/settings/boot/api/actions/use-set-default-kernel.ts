'use client';

import type { bootDefaultSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Boot this entry by default (Set Default). */
export function useSetDefaultKernel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof bootDefaultSchema>) => withStepUp(() => api<{ ok: true }>('/server/boot/default', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBoot(qc),
  });
}
