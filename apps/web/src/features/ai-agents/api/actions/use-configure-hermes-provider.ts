'use client';

import type { HermesConfigOverview } from '@servix/types';
import type { ConfigureHermesProviderInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Configure a provider API key or local OpenAI-compatible endpoint in the managed Hermes runtime. */
export function useConfigureHermesProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ConfigureHermesProviderInput) =>
      api<HermesConfigOverview>('/ai-agents/hermes/providers', { method: 'POST', body: JSON.stringify(input) }),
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
