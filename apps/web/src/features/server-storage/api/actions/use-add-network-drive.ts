'use client';

import type { NetworkDriveType } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Mount a share of another machine and keep it mounted after a restart. */
export function useAddNetworkDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { type: NetworkDriveType; server: string; share: string; mountPoint?: string; username?: string; password?: string; readOnly?: boolean }) => withStepUp(() => api<{ mountPoint: string }>('/server/storage/network-drives/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
