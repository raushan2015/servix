// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Pair with a device in pairing mode, trust it and connect. */
export function usePairBluetoothDevice() {
  return useScopedMutation<{ address: string; label: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/bluetooth/pair', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.address,
        remoteActionLabel: `Pair Bluetooth device ${input.label}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
