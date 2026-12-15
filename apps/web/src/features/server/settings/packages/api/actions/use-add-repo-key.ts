// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Trust a repository signing key (pasted, or fetched on the host from an https URL). */
export function useAddRepoKey() {
  return useScopedMutation<{ name?: string; text?: string; url?: string }, { ok: true; path: string | null }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; path: string | null }>(serverId, '/server/packages/keys/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name ?? input.url ?? 'repo-key',
        remoteActionLabel: `Trust repository signing key ${input.name ?? ''}`.trim(),
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
