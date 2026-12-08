'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Put sshd_config back as it was before Servix changed it. */
export function useResetSshConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<{ ok: true }>('/server/remote-access/reset', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
