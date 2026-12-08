'use client';

import type { SftpSettings } from '@servix/types';
import type { sftpSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** SFTP on/off, chroot, write access and session limit. */
export function useSetSftp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sftpSettingsSchema>) => withStepUp(() => api<SftpSettings>('/server/remote-access/sftp', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
