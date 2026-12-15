// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetPending } from '@servix/types';
import type { firewallRuleIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Delete a firewall rule (rolled back unless confirmed). */
export function useDeleteFirewallRule() {
  return useScopedMutation<z.input<typeof firewallRuleIdSchema>, NetPending>(
    (serverId, input) =>
      serverAwareApi<NetPending>(serverId, '/server/security/firewall/rules/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: String(input.id),
        remoteActionLabel: `Delete firewall rule ${input.id}`,
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
