// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesConfigOverview } from '@servix/types';
import type { ConfigureHermesProviderInput } from '@servix/validation';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Configure a provider API key or local OpenAI-compatible endpoint in the managed Hermes runtime. */
export function useConfigureHermesProvider() {
  return useScopedMutation<ConfigureHermesProviderInput, HermesConfigOverview>(
    (serverId, input) =>
      serverAwareApi<HermesConfigOverview>(serverId, '/ai-agents/hermes/providers', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.provider,
        remoteActionLabel: `Configure Hermes provider ${input.provider}`,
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
