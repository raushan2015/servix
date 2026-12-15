// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ProcessSignalResult } from '@servix/types';
import type { processSignalSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateProcesses } from '../invalidate';

/** Send a signal (terminate, kill, stop…) to processes. */
export function useSignalProcesses() {
  return useScopedMutation<z.input<typeof processSignalSchema>, ProcessSignalResult>(
    (serverId, input) =>
      serverAwareApi<ProcessSignalResult>(serverId, '/server/processes/signal', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `PID ${input.pids.join(', ')}`,
        remoteActionLabel: `Send SIG${input.signal} to ${input.pids.join(', ')}`,
      }),
    (qc, serverId) => invalidateProcesses(qc, serverId),
  );
}
