// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { interfaceNameSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Remove a VLAN, bridge or bond (rolled back unless confirmed). */
export function useRemoveInterface() {
  return useScopedMutation<z.input<typeof interfaceNameSchema>, NetPending>(
    (serverId, input) =>
      serverAwareApi<NetPending>(serverId, '/server/network/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Remove interface ${input.name} (may disrupt remote connection; auto-reverts if unreachable)`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
