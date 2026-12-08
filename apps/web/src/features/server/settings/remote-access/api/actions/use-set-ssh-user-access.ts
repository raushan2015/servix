'use client';

import type { sshUserAccessSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Allow or deny SSH logins for a user. */
export function useSetSshUserAccess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sshUserAccessSchema>) => withStepUp(() => api<{ ok: true }>('/server/remote-access/users/access', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
