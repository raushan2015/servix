'use client';

import type { HostTask, NetworkDriveType } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Install the NFS or SMB client (background task). */
export function useInstallNetworkDriveTools() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { type: NetworkDriveType }) => withStepUp(() => api<HostTask>('/server/storage/network-drives/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
