'use client';

import type { AiAgentsOverview } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Take an AI agent off this server. Its settings and its sign-in stay. */
export function useRemoveAiAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tool: string) => api<void>(`/ai-agents/${tool}`, { method: 'DELETE' }),
    onSuccess: (_data, tool) => {
      qc.setQueryData<AiAgentsOverview>(qk.aiAgents, (prev) =>
        prev
          ? {
              ...prev,
              tools: prev.tools.map((t) =>
                t.key === tool
                  ? { ...t, installed: false, broken: false, version: null, updateAvailable: false, signedIn: null, account: null, limits: [] }
                  : t,
              ),
            }
          : prev,
      );
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.aiAgents }),
        qc.invalidateQueries({ queryKey: qk.chatModels }),
      ]),
  });
}
