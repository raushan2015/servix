'use client';

import type { interfaceNameSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Remove a VLAN, bridge or bond (rolled back unless confirmed). */
export function useRemoveInterface() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof interfaceNameSchema>) => withStepUp(() => api<NetPending>('/server/network/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
