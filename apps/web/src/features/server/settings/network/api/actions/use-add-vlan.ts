'use client';

import type { addVlanSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Add a VLAN interface (rolled back unless confirmed). */
export function useAddVlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof addVlanSchema>) => withStepUp(() => api<NetPending>('/server/network/vlan', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
