// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ExecResult } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateFiles } from '../invalidate';

/** Run one shell command on the server, in a folder (Terminal). */
export function useHostExec() {
  return useScopedMutation<{ command: string; cwd: string }, ExecResult>(
    (serverId, input) =>
      serverAwareApi<ExecResult>(serverId, '/server/files/exec', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.cwd,
        remoteActionLabel: `Run command in ${input.cwd}`,
      }),
    (qc, serverId) => invalidateFiles(qc, serverId),
  );
}
