// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { jobImportSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Import jobs from this page's export or crontab lines. */
export function useImportJobs() {
  return useScopedMutation<z.input<typeof jobImportSchema>, { imported: number }>(
    (serverId, input) =>
      withStepUp(() =>
        serverAwareApi<{ imported: number }>(serverId, '/server/jobs/import', {
          method: 'POST',
          body: JSON.stringify(input),
          targetResource: 'scheduled-jobs',
          remoteActionLabel: 'Import scheduled jobs',
        }),
      ),
    (qc, serverId) => invalidateJobs(qc, serverId),
  );
}
