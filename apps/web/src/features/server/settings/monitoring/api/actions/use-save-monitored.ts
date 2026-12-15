// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** The systemd units the Monitored Services table watches. */
export function useSaveMonitored() {
  return useScopedMutation<string[], unknown>(
    (serverId, units) =>
      serverAwareApi(serverId, '/server/monitoring/services', {
        method: 'POST',
        body: JSON.stringify({ units }),
        targetResource: 'monitored-services',
        remoteActionLabel: 'Save monitored services list',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.monitoring.overview]),
  );
}
