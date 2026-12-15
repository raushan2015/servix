// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Whether a paired device may connect without being asked. */
export function useTrustBluetoothDevice() {
  return useScopedMutation<{ address: string; label: string; on: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/bluetooth/trust', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.address,
        remoteActionLabel: `${input.on ? 'Trust' : 'Untrust'} Bluetooth device ${input.label}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
