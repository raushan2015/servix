'use client';

import type { SmbService } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Install Samba on the server (step-up). */
export function useInstallSamba() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<SmbService>('/server/smb/install', { method: 'POST' })),
    onSuccess: () => invalidateSmb(qc),
  });
}
