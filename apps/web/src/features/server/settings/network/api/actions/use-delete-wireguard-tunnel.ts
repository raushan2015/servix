'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Stop a tunnel and remove it with its keys and devices. */
export function useDeleteWireguardTunnel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string }) => withStepUp(() => api<unknown>('/server/network/wireguard/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
