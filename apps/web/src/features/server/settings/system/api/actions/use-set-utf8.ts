// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { utf8Schema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** UTF-8 encoding on or off. */
export function useSetUtf8() {
  return useScopedMutation<z.input<typeof utf8Schema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/system/locale/utf8', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'utf8',
        remoteActionLabel: `${input.on ? 'Enable' : 'Disable'} UTF-8 encoding`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
