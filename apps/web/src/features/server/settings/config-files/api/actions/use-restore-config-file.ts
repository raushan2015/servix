// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConfigFile } from '@servix/types';
import type { configPathQuery } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Bring back the version before the last save. */
export function useRestoreConfigFile() {
  return useScopedMutation<z.input<typeof configPathQuery>, ConfigFile>(
    (serverId, input) =>
      serverAwareApi<ConfigFile>(serverId, '/server/config-files/restore', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Restore config file ${input.path}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
