// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DnsResolverSettings } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Save the systemd-resolved options (DoT, DNSSEC, LLMNR, mDNS, cache) and restart the resolver. */
export function useSaveResolver() {
  return useScopedMutation<Partial<Omit<DnsResolverSettings, 'supported'>>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/dns/resolver', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'dns-resolver',
        remoteActionLabel: 'Save DNS resolver settings',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'dns'], ['server', 'network']]),
  );
}
