// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Look for Bluetooth devices nearby for a few seconds. */
export function useSearchBluetooth() {
  return useScopedMutation<{ seconds?: number }, { seconds: number }>(
    (serverId, input) =>
      serverAwareApi<{ seconds: number }>(serverId, '/server/network/bluetooth/search', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
