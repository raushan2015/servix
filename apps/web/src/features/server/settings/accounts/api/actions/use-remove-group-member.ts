// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup } from '@servix/types';
import type { groupMemberSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Remove a user from a group. */
export function useRemoveGroupMember() {
  return useScopedMutation<z.input<typeof groupMemberSchema>, HostGroup>(
    (serverId, input) =>
      serverAwareApi<HostGroup>(serverId, '/server/accounts/groups/members/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.user} <- ${input.group}`,
        remoteActionLabel: `Remove ${input.user} from group ${input.group}`,
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
