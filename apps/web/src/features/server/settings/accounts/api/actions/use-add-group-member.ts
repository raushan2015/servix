// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup } from '@servix/types';
import type { groupMemberSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Add a user to a group. */
export function useAddGroupMember() {
  return useScopedMutation<z.input<typeof groupMemberSchema>, HostGroup>(
    (serverId, input) =>
      serverAwareApi<HostGroup>(serverId, '/server/accounts/groups/members', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.user} -> ${input.group}`,
        remoteActionLabel: `Add ${input.user} to group ${input.group}`,
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
