'use client';

import type { interfaceNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Take an interface down and up again. */
export function useRestartInterface() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof interfaceNameSchema>) => api<{ ok: true }>('/server/network/restart', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
