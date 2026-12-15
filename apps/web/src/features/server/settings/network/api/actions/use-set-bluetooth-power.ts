// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Switch the Bluetooth adapter on or off. */
export function useSetBluetoothPower() {
  return useScopedMutation<{ on: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/bluetooth/power', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: 'bluetooth',
        remoteActionLabel: `${input.on ? 'Enable' : 'Disable'} Bluetooth radio`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
