// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ScheduledJob } from '@servix/types';
import type { jobSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Create or update a scheduled job. */
export function useSaveJob() {
  return useScopedMutation<z.input<typeof jobSchema>, ScheduledJob>(
    (serverId, input) =>
      withStepUp(() =>
        serverAwareApi<ScheduledJob>(serverId, '/server/jobs', {
          method: 'POST',
          body: JSON.stringify(input),
          targetResource: input.name,
          remoteActionLabel: `Save scheduled job ${input.name}`,
        }),
      ),
    (qc, serverId) => invalidateJobs(qc, serverId),
  );
}
