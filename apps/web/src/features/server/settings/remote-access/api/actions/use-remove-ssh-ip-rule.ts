'use client';

import type { sshIpRuleRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Remove an allowed/blocked address. */
export function useRemoveSshIpRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sshIpRuleRemoveSchema>) => withStepUp(() => api<{ ok: true }>('/server/remote-access/ip-rules/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
