'use client';

import type { serviceNameQuery } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServices } from '../invalidate';

/** Delete a service created here. */
export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof serviceNameQuery>) => withStepUp(() => api<{ ok: true }>('/server/services/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServices(qc),
  });
}
