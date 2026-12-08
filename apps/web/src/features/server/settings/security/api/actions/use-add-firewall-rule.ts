'use client';

import type { NetPending } from '@servix/types';
import type { firewallRuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** Add a firewall rule (rolled back unless confirmed). */
export function useAddFirewallRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof firewallRuleSchema>) => withStepUp(() => api<NetPending>('/server/security/firewall/rules', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
