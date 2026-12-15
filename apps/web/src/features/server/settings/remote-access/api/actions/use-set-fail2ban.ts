// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Fail2banStatus } from '@servix/types';
import type { fail2banSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Fail2ban SSH jail on/off and its limits. */
export function useSetFail2ban() {
  return useScopedMutation<z.input<typeof fail2banSchema>, Fail2banStatus>(
    (serverId, input) =>
      serverAwareApi<Fail2banStatus>(serverId, '/server/remote-access/fail2ban', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'fail2ban',
        remoteActionLabel: 'Update Fail2ban settings',
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
