// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostUser } from '@servix/types';
import type { createUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Create a local account. */
export function useCreateUser() {
  return useScopedMutation<z.input<typeof createUserSchema>, HostUser>(
    (serverId, input) =>
      serverAwareApi<HostUser>(serverId, '/server/accounts/users', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create user ${input.name}`,
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
