// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Join a Wi-Fi network (saved for the next start of the server). */
export function useConnectWifi() {
  return useScopedMutation<{ name: string; ssid: string; password?: string; hidden?: boolean }, { ok: true; ssid: string }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; ssid: string }>(serverId, '/server/network/wifi/connect', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.ssid,
        remoteActionLabel: `Connect ${input.name} to Wi-Fi ${input.ssid} (may disrupt remote connection)`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
