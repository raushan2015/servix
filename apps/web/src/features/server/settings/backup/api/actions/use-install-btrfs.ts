// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Install the Btrfs tools (background task). */
export function useInstallBtrfs() {
  return useScopedMutation<Record<string, never>, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/btrfs/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'btrfs-progs',
        remoteActionLabel: 'Install Btrfs tools',
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}
