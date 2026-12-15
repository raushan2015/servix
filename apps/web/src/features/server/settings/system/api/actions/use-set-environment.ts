// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { environmentSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Replace /etc/environment variables. */
export function useSetEnvironment() {
  return useScopedMutation<z.input<typeof environmentSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/system/environment', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: '/etc/environment',
        remoteActionLabel: 'Update /etc/environment',
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
