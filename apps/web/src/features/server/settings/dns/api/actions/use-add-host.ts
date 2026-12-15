// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostFileEntry } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Add one mapping to /etc/hosts. */
export function useAddHost() {
  return useScopedMutation<HostFileEntry, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/dns/hosts/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.hostname,
        remoteActionLabel: `Add host ${input.hostname}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'dns'], ['server', 'network']]),
  );
}
