'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Change Tailscale settings; only the ones given are touched. */
export function useSetTailscale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { acceptRoutes?: boolean; advertiseExitNode?: boolean; advertisedRoutes?: string[]; ssh?: boolean; shieldsUp?: boolean; exitNode?: string | null; summary?: string }) => withStepUp(() => api<unknown>('/server/network/tailscale/settings', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
