// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { jobIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Delete a job and its run history. */
export function useDeleteJob() {
  return useScopedMutation<z.input<typeof jobIdSchema>, { ok: true }>(
    (serverId, input) =>
      withStepUp(() =>
        serverAwareApi<{ ok: true }>(serverId, '/server/jobs/delete', {
          method: 'POST',
          body: JSON.stringify(input),
          targetResource: input.id,
          remoteActionLabel: `Delete scheduled job ${input.id}`,
        }),
      ),
    (qc, serverId) => invalidateJobs(qc, serverId),
  );
}
