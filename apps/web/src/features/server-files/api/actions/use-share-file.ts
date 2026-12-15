// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateFiles } from '../invalidate';

/** Create a download link that expires (or has no expiry when hours is 0/null). */
export function useShareFile() {
  return useScopedMutation<{ path: string; hours: number | null }, { url: string; expiresAt: string | null }>(
    (serverId, input) =>
      serverAwareApi<{ url: string; expiresAt: string | null }>(serverId, '/server/files/share', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Create share link for ${input.path}`,
      }),
    (qc, serverId) =>
      Promise.all([
        invalidateFiles(qc, serverId),
        qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.files.shares) }),
      ]),
  );
}
