// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConfigFile } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Keep a copy of the file as it is now (<file>.servix-bak). */
export function useBackupConfigFile() {
  return useScopedMutation<{ path: string }, ConfigFile>(
    (serverId, input) =>
      serverAwareApi<ConfigFile>(serverId, '/server/config-files/backup', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Back up config file ${input.path}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
