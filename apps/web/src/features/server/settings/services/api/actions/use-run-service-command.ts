// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { serviceCommandSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServices } from '../invalidate';

/** Run an allow-listed systemctl / init-script command for one service. */
export function useRunServiceCommand() {
  return useScopedMutation<z.input<typeof serviceCommandSchema>, { code: number | null; output: string }>(
    (serverId, input) =>
      serverAwareApi<{ code: number | null; output: string }>(serverId, '/server/services/command', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
      }),
    (qc, serverId) => invalidateServices(qc, serverId),
  );
}
