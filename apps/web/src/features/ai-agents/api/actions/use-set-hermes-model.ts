'use client';

import type { HermesConfigOverview } from '@servix/types';
import type { SetHermesModelInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Switch the active provider and default model of the managed Hermes runtime. */
export function useSetHermesModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SetHermesModelInput) =>
      api<HermesConfigOverview>('/ai-agents/hermes/model', { method: 'PATCH', body: JSON.stringify(input) }),
    onSuccess: (next) => {
      qc.setQueryData(qk.aiAgentHermes, next);
      void Promise.all([
        qc.invalidateQueries({ queryKey: qk.aiAgentHermes }),
        qc.invalidateQueries({ queryKey: qk.aiAgents }),
        qc.invalidateQueries({ queryKey: qk.chatModels }),
      ]);
    },
  });
}
