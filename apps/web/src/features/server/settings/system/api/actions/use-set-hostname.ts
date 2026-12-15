// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { hostnameSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Rename the server. */
export function useSetHostname() {
  return useScopedMutation<z.input<typeof hostnameSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/system/hostname', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.hostname,
        remoteActionLabel: `Set hostname to ${input.hostname}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
