'use client';

import type { SftpSettings } from '@servix/types';
import type { sftpUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Make a user SFTP-only, or give normal access back. */
export function useSetSftpUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sftpUserSchema>) => withStepUp(() => api<SftpSettings>('/server/remote-access/sftp/user', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
