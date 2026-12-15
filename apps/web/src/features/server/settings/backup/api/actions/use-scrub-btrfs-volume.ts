// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Start (or stop) a scrub of a volume. */
export function useScrubBtrfsVolume() {
  return useScopedMutation<{ uuid: string; name: string; stop?: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/btrfs/scrub', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `${input.stop ? 'Stop' : 'Start'} scrub on Btrfs volume ${input.name}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}
