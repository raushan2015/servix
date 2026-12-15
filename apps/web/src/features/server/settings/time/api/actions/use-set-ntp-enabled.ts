// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ntpEnabledSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** NTP synchronization on or off. */
export function useSetNtpEnabled() {
  return useScopedMutation<z.input<typeof ntpEnabledSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/time/ntp', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'ntp',
        remoteActionLabel: `${input.enabled ? 'Enable' : 'Disable'} NTP sync`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
