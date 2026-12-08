'use client';

import type { sshIpRuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Allow or block an address range for SSH. */
export function useAddSshIpRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sshIpRuleSchema>) => withStepUp(() => api<{ ok: true }>('/server/remote-access/ip-rules', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
