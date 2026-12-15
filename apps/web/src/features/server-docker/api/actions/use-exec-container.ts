// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ExecResult } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Run one command inside a container (Terminal tab). */
export function useExecContainer() {
  return useScopedMutation<{ id: string; command: string; name?: string }, ExecResult>(
    (serverId, input) =>
      serverAwareApi<ExecResult>(serverId, '/server/docker/containers/exec', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name || input.id,
        remoteActionLabel: `Exec command in container ${input.name || input.id}`,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
