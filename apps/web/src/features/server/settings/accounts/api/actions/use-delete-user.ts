// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { deleteUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Delete an account. */
export function useDeleteUser() {
  return useScopedMutation<z.input<typeof deleteUserSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/accounts/users/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete user ${input.name}`,
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
