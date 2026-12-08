'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Take a device out of a tunnel: it is cut off at once. */
export function useRemoveWireguardPeer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { tunnel: string; publicKey: string; name?: string }) => api<unknown>('/server/network/wireguard/peer/remove', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
