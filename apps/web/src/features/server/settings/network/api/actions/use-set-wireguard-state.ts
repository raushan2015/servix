'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Start or stop a tunnel. */
export function useSetWireguardState() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; up: boolean }) => withStepUp(() => api<unknown>('/server/network/wireguard/state', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
