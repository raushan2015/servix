// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup } from '@servix/types';
import type { createGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Create a group. */
export function useCreateGroup() {
  return useScopedMutation<z.input<typeof createGroupSchema>, HostGroup>(
    (serverId, input) =>
      serverAwareApi<HostGroup>(serverId, '/server/accounts/groups', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create group ${input.name}`,
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
