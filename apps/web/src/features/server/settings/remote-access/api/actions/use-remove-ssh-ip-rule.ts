// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { sshIpRuleRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Remove an allowed/blocked address. */
export function useRemoveSshIpRule() {
  return useScopedMutation<z.input<typeof sshIpRuleRemoveSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/remote-access/ip-rules/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.address,
        remoteActionLabel: `Remove SSH IP rule ${input.address}`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
