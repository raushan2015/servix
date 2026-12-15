// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { addVlanSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Add a VLAN interface (rolled back unless confirmed). */
export function useAddVlan() {
  return useScopedMutation<z.input<typeof addVlanSchema>, NetPending>(
    (serverId, input) =>
      serverAwareApi<NetPending>(serverId, '/server/network/vlan', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.parent}.${input.vlanId}`,
        remoteActionLabel: `Create VLAN ${input.parent}.${input.vlanId} (may disrupt remote connection; auto-reverts if unreachable)`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
