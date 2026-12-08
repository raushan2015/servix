'use client';

import type { serviceActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateServices } from '../invalidate';

/** Start, stop, restart or reload a service. */
export function useServiceAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof serviceActionSchema>) => api<{ ok: true }>('/server/services/action', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateServices(qc),
  });
}
