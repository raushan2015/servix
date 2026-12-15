// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Install sudo (background task). */
export function useInstallSudo() {
  return useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/accounts/sudo/install', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'sudo',
        remoteActionLabel: 'Install sudo',
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
