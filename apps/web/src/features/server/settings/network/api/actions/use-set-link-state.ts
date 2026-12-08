'use client';

import type { linkStateSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Enable or disable an interface (disabling is rolled back unless confirmed). */
export function useSetLinkState() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof linkStateSchema>) => withStepUp(() => api<NetPending | { ok: true }>('/server/network/link', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
