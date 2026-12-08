'use client';

import type { serviceOverrideSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServices } from '../invalidate';

/** Save or remove a service's drop-in override. */
export function useSaveServiceOverride() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof serviceOverrideSchema>) => withStepUp(() => api<{ ok: true; path: string }>('/server/services/override', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServices(qc),
  });
}
