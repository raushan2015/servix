// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { jobIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Run a job now, in the background. */
export function useRunJob() {
  return useScopedMutation<z.input<typeof jobIdSchema>, { ok: true }>(
    (serverId, input) =>
      withStepUp(() =>
        serverAwareApi<{ ok: true }>(serverId, '/server/jobs/run', {
          method: 'POST',
          body: JSON.stringify(input),
          targetResource: input.id,
          remoteActionLabel: 'Run scheduled job',
        }),
      ),
    (qc, serverId) => invalidateJobs(qc, serverId),
  );
}
