// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesMessagingActionResult } from '@servix/types';
import type { RevokeHermesPairingInput } from '@servix/validation';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Revoke a paired user's access on a Hermes messaging platform. */
export function useRevokeHermesPairing() {
  return useScopedMutation<RevokeHermesPairingInput, HermesMessagingActionResult>(
    (serverId, input) =>
      serverAwareApi<HermesMessagingActionResult>(serverId, '/ai-agents/hermes/messaging/pairing/revoke', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.platform}:${input.userId}`,
        remoteActionLabel: `Revoke Hermes ${input.platform} pairing`,
      }),
    (qc, serverId, res) => {
      if (res.overview) qc.setQueryData(qk.scoped(serverId, qk.aiAgentHermesMessaging), res.overview);
      return qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgentHermesMessaging) });
    },
  );
}
