'use client';

import type { AiAgentsOverview } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Ask the server and the makers again: versions, newer releases, who is signed in. */
export function useCheckAiAgents() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<AiAgentsOverview>('/ai-agents?fresh=true'),
    onSuccess: (data) => {
      qc.setQueryData(qk.aiAgents, data);
      void qc.invalidateQueries({ queryKey: qk.chatModels });
    },
  });
}
