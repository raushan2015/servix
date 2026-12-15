// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { WifiOverview } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Ask the adapter to listen again (a few seconds) and show what it hears now. */
export function useRescanWifi() {
  return useScopedMutation<{ name: string }, WifiOverview>(
    (serverId, input) => serverAwareApi<WifiOverview>(serverId, `/server/network/wifi?name=${encodeURIComponent(input.name)}&rescan=1`),
    (qc, serverId, data, input) =>
      qc.setQueryData(serverId === 'local' ? qk.network.wifi(input.name) : ['remote', serverId, ...qk.network.wifi(input.name)], data),
  );
}
