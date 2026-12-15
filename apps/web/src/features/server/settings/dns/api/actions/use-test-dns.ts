// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DnsTestResult } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Resolve a name on the host and time the answer — a real resolution test. */
export function useTestDns() {
  return useScopedMutation<string, DnsTestResult>(
    (serverId, name) =>
      serverAwareApi<DnsTestResult>(serverId, '/server/dns/test', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    () => undefined,
  );
}
