'use client';

import type { HermesConfigOverview, HermesProviderId } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Remove stored credentials or endpoint config for a Hermes provider. */
export function useRemoveHermesProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (provider: HermesProviderId | string) =>
      api<HermesConfigOverview>(`/ai-agents/hermes/providers/${encodeURIComponent(provider)}`, { method: 'DELETE' }),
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
