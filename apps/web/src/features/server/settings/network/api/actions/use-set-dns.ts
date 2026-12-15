// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { dnsSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** System-wide DNS servers, search domains and resolver options. */
export function useSetDns() {
  return useScopedMutation<z.input<typeof dnsSettingsSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/network/dns', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'dns',
        remoteActionLabel: 'Update DNS settings',
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
