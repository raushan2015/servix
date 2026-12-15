// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Install packages (background task with a live log). */
export function useInstallPackages() {
  return useScopedMutation<{ names: string[] }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/packages/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.names.join(', '),
        remoteActionLabel: `Install packages: ${input.names.join(', ')}`,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
