// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Install BlueZ and start its service (background task). */
export function useInstallBluetooth() {
  return useScopedMutation<Record<string, never>, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/network/bluetooth/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'bluez',
        remoteActionLabel: 'Install BlueZ Bluetooth support',
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
