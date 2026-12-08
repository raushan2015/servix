'use client';

import type { HermesMessagingActionResult } from '@servix/types';
import type { ApproveHermesPairingInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Approve a pending DM pairing code on a Hermes messaging platform. */
export function useApproveHermesPairing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ApproveHermesPairingInput) =>
      api<HermesMessagingActionResult>('/ai-agents/hermes/messaging/pairing/approve', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (res) => {
      if (res.overview) qc.setQueryData(qk.aiAgentHermesMessaging, res.overview);
      void qc.invalidateQueries({ queryKey: qk.aiAgentHermesMessaging });
    },
  });
}
