// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Pull an image (waits until done). */
export function usePullImage() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, image) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/images/pull', {
        method: 'POST',
        body: JSON.stringify({ image }),
        targetResource: image,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
