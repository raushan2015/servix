'use client';

import type { SshAuthorizedKey } from '@servix/types';
import type { sshKeySchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Add an authorized public key for a user. */
export function useAddSshKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sshKeySchema>) => withStepUp(() => api<SshAuthorizedKey>('/server/remote-access/keys', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
