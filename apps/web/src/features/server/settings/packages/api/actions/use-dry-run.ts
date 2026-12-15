// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Simulate a full upgrade and return the package manager's own report. */
export function useDryRun() {
  return useScopedMutation<Record<string, never>, { text: string }>(
    (serverId, input) =>
      serverAwareApi<{ text: string }>(serverId, '/server/packages/dry-run', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'packages',
        remoteActionLabel: 'Dry-run package upgrade',
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
