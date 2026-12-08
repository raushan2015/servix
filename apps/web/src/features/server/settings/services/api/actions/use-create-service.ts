'use client';

import type { customServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServices } from '../invalidate';

/** Create a systemd service for a program (Custom Service / templates). */
export function useCreateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof customServiceSchema>) => withStepUp(() => api<{ ok: true; name: string }>('/server/services/create', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServices(qc),
  });
}
