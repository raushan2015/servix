// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Change Tailscale settings; only the ones given are touched. */
export function useSetTailscale() {
  return useScopedMutation<{ acceptRoutes?: boolean; advertiseExitNode?: boolean; advertisedRoutes?: string[]; ssh?: boolean; shieldsUp?: boolean; exitNode?: string | null; summary?: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/tailscale/settings', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'tailscale',
        remoteActionLabel: input.summary ?? 'Update Tailscale settings',
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
