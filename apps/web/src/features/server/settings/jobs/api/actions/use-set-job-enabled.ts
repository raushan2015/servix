// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ScheduledJob } from '@servix/types';
import type { jobEnableSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Enable or disable a job. */
export function useSetJobEnabled() {
  return useScopedMutation<z.input<typeof jobEnableSchema>, ScheduledJob>(
    (serverId, input) =>
      withStepUp(() =>
        serverAwareApi<ScheduledJob>(serverId, '/server/jobs/enable', {
          method: 'POST',
          body: JSON.stringify(input),
          targetResource: input.id,
          remoteActionLabel: input.enabled ? 'Enable scheduled job' : 'Disable scheduled job',
        }),
      ),
    (qc, serverId) => invalidateJobs(qc, serverId),
  );
}
