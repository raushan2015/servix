// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { UpsActionResult, UpsQuickActionPayload } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

export function useRunUpsAction() {
  return useScopedMutation<UpsQuickActionPayload, UpsActionResult>(
    (serverId, input) =>
      serverAwareApi<UpsActionResult>(serverId, '/server/ups/action', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.deviceId ?? 'ups',
        remoteActionLabel: `UPS action: ${input.action}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'ups']]),
  );
}
