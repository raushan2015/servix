// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ntpServersSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** NTP servers (checked = used). */
export function useSetNtpServers() {
  return useScopedMutation<z.input<typeof ntpServersSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/time/servers', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'ntp-servers',
        remoteActionLabel: 'Update NTP servers',
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
