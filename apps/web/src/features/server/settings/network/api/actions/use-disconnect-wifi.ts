// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Leave the Wi-Fi network an adapter is on. */
export function useDisconnectWifi() {
  return useScopedMutation<{ name: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/wifi/disconnect', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Disconnect Wi-Fi on ${input.name} (may disrupt remote connection)`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
