// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Ask for leave to open a shell in a container (carries the password prompt); the shell itself is a WebSocket. */
export function useOpenContainerShell() {
  return useScopedMutation<{ id: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/containers/shell', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
      }),
    () => undefined,
  );
}
