// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostUser } from '@servix/types';
import type { userLockSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Disable or enable an account. */
export function useLockUser() {
  return useScopedMutation<z.input<typeof userLockSchema>, HostUser>(
    (serverId, input) =>
      serverAwareApi<HostUser>(serverId, '/server/accounts/users/lock', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `${input.locked ? 'Lock' : 'Unlock'} user ${input.name}`,
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
