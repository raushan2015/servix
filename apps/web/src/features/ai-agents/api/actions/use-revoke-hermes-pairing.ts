'use client';

import type { HermesMessagingActionResult } from '@servix/types';
import type { RevokeHermesPairingInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Revoke a paired user's access on a Hermes messaging platform. */
export function useRevokeHermesPairing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RevokeHermesPairingInput) =>
      api<HermesMessagingActionResult>('/ai-agents/hermes/messaging/pairing/revoke', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (res) => {
      if (res.overview) qc.setQueryData(qk.aiAgentHermesMessaging, res.overview);
      void qc.invalidateQueries({ queryKey: qk.aiAgentHermesMessaging });
    },
  });
}
