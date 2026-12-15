// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Change the name other Bluetooth devices see. */
export function useRenameBluetooth() {
  return useScopedMutation<{ name: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/bluetooth/rename', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Rename Bluetooth adapter to ${input.name}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
