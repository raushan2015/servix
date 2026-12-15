// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ExecResult } from '@servix/types';
import type { smartTestSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Start a SMART self-test. */
export function useSmartSelfTest() {
  return useScopedMutation<z.input<typeof smartTestSchema>, ExecResult>(
    (serverId, input) =>
      serverAwareApi<ExecResult>(serverId, '/server/storage/smart-test', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.disk,
        remoteActionLabel: `Run SMART test on ${input.disk}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
