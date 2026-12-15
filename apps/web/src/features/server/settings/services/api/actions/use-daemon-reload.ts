// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServices } from '../invalidate';

/** systemctl daemon-reload (after unit files change). */
export function useDaemonReload() {
  return useScopedMutation<void, { ok: true }>(
    (serverId) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/services/daemon-reload', {
        method: 'POST',
        body: '{}',
        targetResource: 'systemd',
      }),
    (qc, serverId) => invalidateServices(qc, serverId),
  );
}
