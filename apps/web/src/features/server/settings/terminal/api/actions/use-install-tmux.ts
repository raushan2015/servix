// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Install tmux from the server's package manager; returns the task to follow. */
export function useInstallTmux() {
  return useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/terminal/tmux/install', {
        method: 'POST',
        body: '{}',
        targetResource: 'tmux',
      }),
    () => undefined,
  );
}
