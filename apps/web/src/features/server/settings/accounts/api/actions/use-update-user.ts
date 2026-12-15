// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostUser } from '@servix/types';
import type { updateUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Change full name, shell, groups or sudo. */
export function useUpdateUser() {
  return useScopedMutation<z.input<typeof updateUserSchema>, HostUser>(
    (serverId, input) =>
      serverAwareApi<HostUser>(serverId, '/server/accounts/users/update', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Update user ${input.name}`,
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
