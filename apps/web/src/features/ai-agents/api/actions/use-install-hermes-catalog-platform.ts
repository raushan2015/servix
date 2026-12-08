'use client';

import type { HermesMessagingActionResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Install a community catalog messaging adapter into Hermes Agent. */
export function useInstallHermesCatalogPlatform() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      api<HermesMessagingActionResult>(`/ai-agents/hermes/messaging/catalog/${encodeURIComponent(name)}/install`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: (res) => {
      if (res.overview) qc.setQueryData(qk.aiAgentHermesMessaging, res.overview);
      void qc.invalidateQueries({ queryKey: qk.aiAgentHermesMessaging });
    },
  });
}
