'use client';

import type { addRouteSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Add a route (rolled back unless confirmed). */
export function useAddRoute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof addRouteSchema>) => withStepUp(() => api<NetPending>('/server/network/route', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
