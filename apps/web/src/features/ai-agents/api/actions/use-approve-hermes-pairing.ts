// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesMessagingActionResult } from '@servix/types';
import type { ApproveHermesPairingInput } from '@servix/validation';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Approve a pending DM pairing code on a Hermes messaging platform. */
export function useApproveHermesPairing() {
  return useScopedMutation<ApproveHermesPairingInput, HermesMessagingActionResult>(
    (serverId, input) =>
      serverAwareApi<HermesMessagingActionResult>(serverId, '/ai-agents/hermes/messaging/pairing/approve', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.platform}:${input.code}`,
        remoteActionLabel: `Approve Hermes ${input.platform} pairing`,
      }),
    (qc, serverId, res) => {
      if (res.overview) qc.setQueryData(qk.scoped(serverId, qk.aiAgentHermesMessaging), res.overview);
      return qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgentHermesMessaging) });
    },
  );
}
