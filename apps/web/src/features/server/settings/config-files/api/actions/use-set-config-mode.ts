// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConfigFile } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Change a file's permissions, owner or group. */
export function useSetConfigMode() {
  return useScopedMutation<{ path: string; mode?: string; owner?: string; group?: string }, ConfigFile>(
    (serverId, input) =>
      serverAwareApi<ConfigFile>(serverId, '/server/config-files/mode', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Change permissions on ${input.path}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
