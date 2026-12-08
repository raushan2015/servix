'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Connect Tailscale; a server that is not signed in gets a sign-in page back, or is signed in with an auth key. */
export function useConnectTailscale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { authKey?: string }) => withStepUp(() => api<{ authUrl: string | null }>('/server/network/tailscale/connect', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
