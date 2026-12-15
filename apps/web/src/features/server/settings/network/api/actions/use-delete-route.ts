// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { deleteRouteSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Delete a route (rolled back unless confirmed). */
export function useDeleteRoute() {
  return useScopedMutation<z.input<typeof deleteRouteSchema>, NetPending>(
    (serverId, input) =>
      serverAwareApi<NetPending>(serverId, '/server/network/route/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.destination,
        remoteActionLabel: `Delete route ${input.destination} (may disrupt remote connection; auto-reverts if unreachable)`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
