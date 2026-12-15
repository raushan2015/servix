// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConfigFile } from '@servix/types';
import type { configWriteSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Save a file under /etc. */
export function useWriteConfigFile() {
  return useScopedMutation<z.input<typeof configWriteSchema>, ConfigFile>(
    (serverId, input) =>
      serverAwareApi<ConfigFile>(serverId, '/server/config-files', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Write config file ${input.path}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
