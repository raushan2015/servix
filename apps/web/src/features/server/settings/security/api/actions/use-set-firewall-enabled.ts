// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetPending } from '@servix/types';
import type { firewallEnabledSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Turn the firewall on (confirmed from this page) or off. */
export function useSetFirewallEnabled() {
  return useScopedMutation<z.input<typeof firewallEnabledSchema>, NetPending | { ok: true }>(
    (serverId, input) =>
      serverAwareApi<NetPending | { ok: true }>(serverId, '/server/security/firewall/enabled', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'firewall',
        remoteActionLabel: `${input.enabled ? 'Enable' : 'Disable'} firewall`,
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
