'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Add a device to a tunnel; returns the configuration for the device. */
export function useAddWireguardPeer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { tunnel: string; name: string; endpoint: string; allowed: 'all' | 'tunnel'; dns?: string }) => withStepUp(() => api<{ publicKey: string; name: string; config: string }>('/server/network/wireguard/peer/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
