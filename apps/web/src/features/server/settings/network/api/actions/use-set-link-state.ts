// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { linkStateSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Enable or disable an interface (disabling is rolled back unless confirmed). */
export function useSetLinkState() {
  return useScopedMutation<z.input<typeof linkStateSchema>, NetPending | { ok: true }>(
    (serverId, input) =>
      serverAwareApi<NetPending | { ok: true }>(serverId, '/server/network/link', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `${input.up ? 'Enable' : 'Disable'} interface ${input.name}${input.up ? '' : ' (may disrupt remote connection; auto-reverts if unreachable)'}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
