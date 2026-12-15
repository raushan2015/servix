// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { localeSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** System language / locale. */
export function useSetLocale() {
  return useScopedMutation<z.input<typeof localeSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/system/locale', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.language ?? input.lang ?? 'locale',
        remoteActionLabel: 'Update system locale',
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
