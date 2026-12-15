// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LoginPolicy } from '@servix/types';
import type { loginPolicySchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Password and login policy. */
export function useSetLoginPolicy() {
  return useScopedMutation<z.input<typeof loginPolicySchema>, LoginPolicy>(
    (serverId, input) =>
      serverAwareApi<LoginPolicy>(serverId, '/server/accounts/policy', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'login-policy',
        remoteActionLabel: 'Update login policy',
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
