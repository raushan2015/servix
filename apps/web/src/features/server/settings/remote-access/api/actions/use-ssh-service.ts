'use client';

import type { SshServiceStatus } from '@servix/types';
import type { sshServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Start, stop, restart, enable or disable the SSH server. */
export function useSshService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sshServiceSchema>) => withStepUp(() => api<SshServiceStatus>('/server/remote-access/service', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
