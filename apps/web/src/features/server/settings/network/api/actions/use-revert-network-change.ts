'use client';

import type { netChangeIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Undo a network change now. */
export function useRevertNetworkChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof netChangeIdSchema>) => api<{ ok: true }>('/server/network/revert', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
