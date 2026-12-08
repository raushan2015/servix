'use client';

import type { HermesMessagingOverview } from '@servix/types';
import type { ControlHermesGatewayInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Start, stop, or restart the isolated Hermes messaging gateway daemon. */
export function useControlHermesGateway() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ControlHermesGatewayInput) =>
      api<HermesMessagingOverview>('/ai-agents/hermes/messaging/gateway', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (next) => {
      qc.setQueryData(qk.aiAgentHermesMessaging, next);
      void qc.invalidateQueries({ queryKey: qk.aiAgentHermes });
    },
  });
}
