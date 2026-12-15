// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Disconnect a device (it stays paired). */
export function useDisconnectBluetoothDevice() {
  return useScopedMutation<{ address: string; label: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/bluetooth/disconnect', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.address,
        remoteActionLabel: `Disconnect Bluetooth device ${input.label}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
