// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { sshIpRuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Allow or block an address range for SSH. */
export function useAddSshIpRule() {
  return useScopedMutation<z.input<typeof sshIpRuleSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/remote-access/ip-rules', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.address,
        remoteActionLabel: `Add SSH ${input.list} rule for ${input.address}`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
