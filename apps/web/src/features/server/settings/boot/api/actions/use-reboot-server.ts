// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { rebootSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Reboot: normally, into firmware setup, recovery mode, or one entry once. Never retried automatically. */
export function useRebootServer() {
  return useScopedMutation<z.input<typeof rebootSchema>, { ok: true; rebootingIn: number }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; rebootingIn: number }>(serverId, '/server/boot/reboot', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.entryId ?? 'server',
        remoteActionLabel: `Reboot server (${input.mode ?? 'normal'})`,
      }),
    (qc, serverId) => invalidateBoot(qc, serverId),
    { retry: false },
  );
}
