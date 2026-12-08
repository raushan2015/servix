'use client';

import type { sshSessionSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** End an SSH session. */
export function useTerminateSshSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sshSessionSchema>) => withStepUp(() => api<{ ok: true }>('/server/remote-access/sessions/terminate', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
