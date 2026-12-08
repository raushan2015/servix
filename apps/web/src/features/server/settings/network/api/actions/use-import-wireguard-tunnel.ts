'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Save a configuration file from a VPN provider or another server as a tunnel. */
export function useImportWireguardTunnel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; config: string }) => withStepUp(() => api<{ name: string }>('/server/network/wireguard/import', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
