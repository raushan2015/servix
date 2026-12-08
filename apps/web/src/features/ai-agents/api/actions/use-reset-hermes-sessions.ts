'use client';

import type { ResetHermesSessionsInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Reset persisted per-user (or workspace-wide) Hermes AI Chat sessions. */
export function useResetHermesSessions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ResetHermesSessionsInput) =>
      api<{ cleared: number }>('/ai-agents/hermes/sessions/reset', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.aiAgentHermes });
    },
  });
}
