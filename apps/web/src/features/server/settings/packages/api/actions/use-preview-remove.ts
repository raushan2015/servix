// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** What removing these packages would take with them — nothing is changed. */
export function usePreviewRemove() {
  return useScopedMutation<{ names: string[]; purge?: boolean }, { removes: string[]; text: string }>(
    (serverId, input) =>
      serverAwareApi<{ removes: string[]; text: string }>(serverId, '/server/packages/remove/preview', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
