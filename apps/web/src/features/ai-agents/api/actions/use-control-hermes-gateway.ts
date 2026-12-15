// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesMessagingOverview } from '@servix/types';
import type { ControlHermesGatewayInput } from '@servix/validation';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Start, stop, or restart the isolated Hermes messaging gateway daemon. */
export function useControlHermesGateway() {
  return useScopedMutation<ControlHermesGatewayInput, HermesMessagingOverview>(
    (serverId, input) =>
      serverAwareApi<HermesMessagingOverview>(serverId, '/ai-agents/hermes/messaging/gateway', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: 'hermes-gateway',
        remoteActionLabel: `${input.action} Hermes messaging gateway`,
      }),
    (qc, serverId, next) => {
      qc.setQueryData(qk.scoped(serverId, qk.aiAgentHermesMessaging), next);
      return qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgentHermes) });
    },
  );
}
