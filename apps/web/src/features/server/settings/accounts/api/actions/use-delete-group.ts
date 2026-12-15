// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { groupNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Delete a group. */
export function useDeleteGroup() {
  return useScopedMutation<z.input<typeof groupNameSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/accounts/groups/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete group ${input.name}`,
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
