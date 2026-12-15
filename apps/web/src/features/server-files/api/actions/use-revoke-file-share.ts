// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Take a download link back before it ends. */
export function useRevokeFileShare() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, id) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/files/shares/revoke', {
        method: 'POST',
        body: JSON.stringify({ id }),
        targetResource: id,
        remoteActionLabel: `Revoke shared file link ${id}`,
      }),
    (qc, serverId) => qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.files.shares) }),
  );
}
