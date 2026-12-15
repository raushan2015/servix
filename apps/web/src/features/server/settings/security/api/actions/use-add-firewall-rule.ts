// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetPending } from '@servix/types';
import type { firewallRuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Add a firewall rule (rolled back unless confirmed). */
export function useAddFirewallRule() {
  return useScopedMutation<z.input<typeof firewallRuleSchema>, NetPending>(
    (serverId, input) =>
      serverAwareApi<NetPending>(serverId, '/server/security/firewall/rules', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.port ? `port ${input.port}` : 'firewall',
        remoteActionLabel: `Add ${input.action} firewall rule${input.port ? ` for port ${input.port}` : ''}`,
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
