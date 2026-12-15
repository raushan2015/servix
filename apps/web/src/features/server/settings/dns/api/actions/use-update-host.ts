// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostFileEntry } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Rewrite one /etc/hosts mapping in place. */
export function useUpdateHost() {
  return useScopedMutation<HostFileEntry & { oldIp: string; oldHostname: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/dns/hosts/update', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.hostname,
        remoteActionLabel: `Update host ${input.hostname}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'dns'], ['server', 'network']]),
  );
}
