'use client';

import type { NetPending } from '@servix/types';
import type { firewallEnabledSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** Turn the firewall on (confirmed from this page) or off. */
export function useSetFirewallEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof firewallEnabledSchema>) => withStepUp(() => api<NetPending | { ok: true }>('/server/security/firewall/enabled', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
