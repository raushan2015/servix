// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ProcessSignalResult } from '@servix/types';
import type { processSignalByNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateProcesses } from '../invalidate';

/** Signal every process with this name (Kill by Name). */
export function useSignalByName() {
  return useScopedMutation<z.input<typeof processSignalByNameSchema>, ProcessSignalResult>(
    (serverId, input) =>
      serverAwareApi<ProcessSignalResult>(serverId, '/server/processes/signal-name', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Send SIG${input.signal} to ${input.name}`,
      }),
    (qc, serverId) => invalidateProcesses(qc, serverId),
  );
}
