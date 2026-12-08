'use client';

import type { addGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Build a bridge or bond from ports (rolled back unless confirmed). */
export function useAddGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof addGroupSchema>) => withStepUp(() => api<NetPending>('/server/network/group', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
