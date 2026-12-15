// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LogSource } from '@servix/types';
import type { logCustomPathSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLogs } from '../invalidate';

/** Watch another log file (Custom Logs). */
export function useAddLogFile() {
  return useScopedMutation<z.input<typeof logCustomPathSchema>, LogSource>(
    (serverId, input) =>
      serverAwareApi<LogSource>(serverId, '/server/logs/custom', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Watch log file ${input.path}`,
      }),
    (qc, serverId) => invalidateLogs(qc, serverId),
  );
}
