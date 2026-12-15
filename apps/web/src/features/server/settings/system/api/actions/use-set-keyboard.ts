// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { keyboardSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Keyboard layout. */
export function useSetKeyboard() {
  return useScopedMutation<z.input<typeof keyboardSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/system/locale/keyboard', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.layout,
        remoteActionLabel: `Set keyboard layout to ${input.layout}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
