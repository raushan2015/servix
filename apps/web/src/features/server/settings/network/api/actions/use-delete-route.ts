'use client';

import type { deleteRouteSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Delete a route (rolled back unless confirmed). */
export function useDeleteRoute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof deleteRouteSchema>) => withStepUp(() => api<NetPending>('/server/network/route/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
