// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Whether a saved Wi-Fi network is joined by itself when in range. */
export function useSetWifiAutoconnect() {
  return useScopedMutation<{ uuid: string; ssid: string; autoconnect: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/wifi/autoconnect', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.ssid,
        remoteActionLabel: `${input.autoconnect ? 'Enable' : 'Disable'} Wi-Fi autoconnect for ${input.ssid}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
