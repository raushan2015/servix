'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateRemoteAccess } from '../invalidate';

/** Connect to the SSH port from the server and read its greeting. */
export function useTestSshConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ ok: boolean; banner: string | null; ms: number; target: string; error: string | null }>('/server/remote-access/test', { method: 'POST', body: '{}' }),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
