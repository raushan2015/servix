// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { UpsDeviceConfig } from '@servix/types';
import type { upsSaveDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

export function useSaveUps() {
  return useScopedMutation<z.input<typeof upsSaveDeviceSchema>, UpsDeviceConfig>(
    (serverId, input) =>
      serverAwareApi<UpsDeviceConfig>(serverId, '/server/ups/save', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name || input.upsName,
        remoteActionLabel: `Save UPS ${input.name || input.upsName}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'ups']]),
  );
}
