// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Install the ticked tools (one background task; the page follows its log). */
export function useInstallTools() {
  return useScopedMutation<{ keys: string[] }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/settings/tools/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.keys.join(', '),
        remoteActionLabel: `Install server tools (${input.keys.length})`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['activity']]),
  );
}
