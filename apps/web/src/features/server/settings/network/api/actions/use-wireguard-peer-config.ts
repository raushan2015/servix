'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** The configuration that was made for a device, to show or scan again. */
export function useWireguardPeerConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { tunnel: string; publicKey: string }) => withStepUp(() => api<{ name: string; config: string }>('/server/network/wireguard/peer/config', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
