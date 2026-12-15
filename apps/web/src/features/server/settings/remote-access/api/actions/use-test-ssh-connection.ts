// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Connect to the SSH port from the server and read its greeting. */
export function useTestSshConnection() {
  return useScopedMutation<void, { ok: boolean; banner: string | null; ms: number; target: string; error: string | null }>(
    (serverId) =>
      serverAwareApi<{ ok: boolean; banner: string | null; ms: number; target: string; error: string | null }>(
        serverId,
        '/server/remote-access/test',
        { method: 'POST', body: '{}' },
      ),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
