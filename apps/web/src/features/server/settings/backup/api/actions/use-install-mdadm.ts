// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRaid } from '../invalidate';

/** Install mdadm, the tool that builds and repairs arrays (background task). */
export function useInstallMdadm() {
  return useScopedMutation<Record<string, never>, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/raid/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'mdadm',
        remoteActionLabel: 'Install mdadm RAID tools',
      }),
    (qc, serverId) => invalidateRaid(qc, serverId),
  );
}
