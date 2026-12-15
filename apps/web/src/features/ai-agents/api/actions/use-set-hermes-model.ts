// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesConfigOverview } from '@servix/types';
import type { SetHermesModelInput } from '@servix/validation';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Switch the active provider and default model of the managed Hermes runtime. */
export function useSetHermesModel() {
  return useScopedMutation<SetHermesModelInput, HermesConfigOverview>(
    (serverId, input) =>
      serverAwareApi<HermesConfigOverview>(serverId, '/ai-agents/hermes/model', {
        method: 'PATCH',
        body: JSON.stringify(input),
        targetResource: input.defaultModel,
        remoteActionLabel: 'Set Hermes default model',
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
