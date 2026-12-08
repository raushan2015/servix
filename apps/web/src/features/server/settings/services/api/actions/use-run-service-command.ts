'use client';

import type { serviceCommandSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServices } from '../invalidate';

/** Run an allow-listed systemctl / init-script command for one service. */
export function useRunServiceCommand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof serviceCommandSchema>) => withStepUp(() => api<{ code: number | null; output: string }>('/server/services/command', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServices(qc),
  });
}
