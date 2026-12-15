// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { serviceStartupSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServices } from '../invalidate';

/** Start a service at boot, not, or mask it (systemd). */
export function useSetServiceStartup() {
  return useScopedMutation<z.input<typeof serviceStartupSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/services/startup', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
      }),
    (qc, serverId) => invalidateServices(qc, serverId),
  );
}
