'use client';

import type { SshConfig } from '@servix/types';
import type { sshSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Port, listen address and authentication settings. */
export function useSetSshSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sshSettingsSchema>) => withStepUp(() => api<SshConfig | null>('/server/remote-access/settings', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
