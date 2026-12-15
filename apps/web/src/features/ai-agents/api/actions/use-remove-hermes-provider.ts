// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesConfigOverview, HermesProviderId } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Remove stored credentials or endpoint config for a Hermes provider. */
export function useRemoveHermesProvider() {
  return useScopedMutation<HermesProviderId | string, HermesConfigOverview>(
    (serverId, provider) =>
      serverAwareApi<HermesConfigOverview>(serverId, `/ai-agents/hermes/providers/${encodeURIComponent(provider)}`, {
        method: 'DELETE',
        targetResource: String(provider),
        remoteActionLabel: `Remove Hermes provider ${provider}`,
      }),
    (qc, serverId, next) => {
      qc.setQueryData(qk.scoped(serverId, qk.aiAgentHermes), next);
      return Promise.all([
        qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgentHermes) }),
        qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgents) }),
        qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.chatModels) }),
      ]);
    },
  );
}
