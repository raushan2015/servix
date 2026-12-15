// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Switch the Wi-Fi radio on or off. */
export function useSetWifiRadio() {
  return useScopedMutation<{ on: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/wifi/radio', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'wifi',
        remoteActionLabel: `${input.on ? 'Enable' : 'Disable'} Wi-Fi radio${input.on ? '' : ' (may disrupt remote connection)'}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
