'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Create a tunnel other devices connect to, and start it. */
export function useCreateWireguardTunnel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; address: string; listenPort: number; nat: boolean }) => withStepUp(() => api<{ name: string }>('/server/network/wireguard/create', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
