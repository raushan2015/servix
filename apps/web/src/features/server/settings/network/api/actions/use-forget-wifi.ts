// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Delete a saved Wi-Fi network with its password. */
export function useForgetWifi() {
  return useScopedMutation<{ uuid: string; ssid: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/wifi/forget', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.ssid,
        remoteActionLabel: `Forget Wi-Fi network ${input.ssid}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
