// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { addGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Build a bridge or bond from ports (rolled back unless confirmed). */
export function useAddGroup() {
  return useScopedMutation<z.input<typeof addGroupSchema>, NetPending>(
    (serverId, input) =>
      serverAwareApi<NetPending>(serverId, '/server/network/group', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create network ${input.kind} ${input.name} (may disrupt remote connection; auto-reverts if unreachable)`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
