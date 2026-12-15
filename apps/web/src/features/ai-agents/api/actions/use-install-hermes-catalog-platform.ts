// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesMessagingActionResult } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Install a community catalog messaging adapter into Hermes Agent. */
export function useInstallHermesCatalogPlatform() {
  return useScopedMutation<string, HermesMessagingActionResult>(
    (serverId, name) =>
      serverAwareApi<HermesMessagingActionResult>(serverId, `/ai-agents/hermes/messaging/catalog/${encodeURIComponent(name)}/install`, {
        method: 'POST',
        body: '{}',
        targetResource: name,
        remoteActionLabel: `Install Hermes catalog adapter ${name}`,
      }),
    (qc, serverId, res) => {
      if (res.overview) qc.setQueryData(qk.scoped(serverId, qk.aiAgentHermesMessaging), res.overview);
      return qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgentHermesMessaging) });
    },
  );
}
