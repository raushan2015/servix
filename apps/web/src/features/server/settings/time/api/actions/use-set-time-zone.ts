// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { timeZoneSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Time zone. */
export function useSetTimeZone() {
  return useScopedMutation<z.input<typeof timeZoneSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/time/zone', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.timeZone,
        remoteActionLabel: `Set time zone to ${input.timeZone}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
