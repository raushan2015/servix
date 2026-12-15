// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Connect a paired device. */
export function useConnectBluetoothDevice() {
  return useScopedMutation<{ address: string; label: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/bluetooth/connect', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.address,
        remoteActionLabel: `Connect Bluetooth device ${input.label}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
