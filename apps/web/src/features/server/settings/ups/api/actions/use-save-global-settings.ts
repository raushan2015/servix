// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { UpsGlobalSettings } from '@servix/types';
import type { upsGlobalSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

export function useSaveGlobalSettings() {
  return useScopedMutation<z.input<typeof upsGlobalSettingsSchema>, UpsGlobalSettings>(
    (serverId, input) =>
      serverAwareApi<UpsGlobalSettings>(serverId, '/server/ups/global', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'ups-global',
        remoteActionLabel: 'Save UPS global settings',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'ups']]),
  );
}
