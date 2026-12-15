// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesMessagingOverview } from '@servix/types';
import type { UpdateHermesPlatformInput } from '@servix/validation';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Update credentials, allowlists, or enablement state for a Hermes messaging platform. */
export function useUpdateHermesPlatform() {
  return useScopedMutation<UpdateHermesPlatformInput & { platform: string }, HermesMessagingOverview>(
    (serverId, { platform, ...body }) =>
      serverAwareApi<HermesMessagingOverview>(serverId, `/ai-agents/hermes/messaging/platforms/${encodeURIComponent(platform)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
        targetResource: platform,
        remoteActionLabel: `Update Hermes ${platform} platform`,
      }),
    (qc, serverId, next) => {
      qc.setQueryData(qk.scoped(serverId, qk.aiAgentHermesMessaging), next);
      return qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgentHermes) });
    },
  );
}
