'use client';

import type { AiAgentsOverview } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Sign an AI agent out of its maker's account. */
export function useSignOutAiAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tool: string) => api<void>(`/ai-agents/${tool}/sign-out`, { method: 'POST' }),
    onSuccess: (_data, tool) => {
      qc.setQueryData<AiAgentsOverview>(qk.aiAgents, (prev) =>
        prev
          ? {
              ...prev,
              tools: prev.tools.map((t) =>
                t.key === tool ? { ...t, signedIn: false, account: null, limits: [] } : t,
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
