'use client';

import type { rebootSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Reboot: normally, into firmware setup, recovery mode, or one entry once. */
export function useRebootServer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof rebootSchema>) => withStepUp(() => api<{ ok: true; rebootingIn: number }>('/server/boot/reboot', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBoot(qc),
  });
}
