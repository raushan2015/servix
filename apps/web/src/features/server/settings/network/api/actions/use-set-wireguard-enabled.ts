'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Start a tunnel with the server, or not. */
export function useSetWireguardEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; enabled: boolean }) => api<unknown>('/server/network/wireguard/enabled', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
