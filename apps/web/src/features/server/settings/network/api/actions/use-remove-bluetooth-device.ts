// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Forget a device: its pairing is deleted. */
export function useRemoveBluetoothDevice() {
  return useScopedMutation<{ address: string; label: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/bluetooth/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.address,
        remoteActionLabel: `Forget Bluetooth device ${input.label}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
