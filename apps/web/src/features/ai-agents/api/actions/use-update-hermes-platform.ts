'use client';

import type { HermesMessagingOverview } from '@servix/types';
import type { UpdateHermesPlatformInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Update credentials, allowlists, or enablement state for a Hermes messaging platform. */
export function useUpdateHermesPlatform() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ platform, ...body }: UpdateHermesPlatformInput & { platform: string }) =>
      api<HermesMessagingOverview>(`/ai-agents/hermes/messaging/platforms/${encodeURIComponent(platform)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    onSuccess: (next) => {
      qc.setQueryData(qk.aiAgentHermesMessaging, next);
      void qc.invalidateQueries({ queryKey: qk.aiAgentHermes });
    },
  });
}
