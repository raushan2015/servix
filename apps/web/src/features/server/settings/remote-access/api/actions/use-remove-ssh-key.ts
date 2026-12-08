'use client';

import type { sshKeyRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Remove an authorized key. */
export function useRemoveSshKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sshKeyRemoveSchema>) => withStepUp(() => api<{ ok: true }>('/server/remote-access/keys/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
