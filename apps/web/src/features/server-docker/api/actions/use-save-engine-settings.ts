// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { engineSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

export interface SaveEngineResult {
  result: 'applied' | 'restart' | 'unchanged';
  restartNeeded: string[];
}

/** Save the Docker engine settings: the form's fields, or the whole file. */
export function useSaveEngineSettings() {
  return useScopedMutation<z.input<typeof engineSettingsSchema>, SaveEngineResult>(
    (serverId, input) =>
      serverAwareApi<SaveEngineResult>(serverId, '/server/docker/engine', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'docker-engine',
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
