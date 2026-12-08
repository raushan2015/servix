'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Install cryptsetup (background task). */
export function useInstallEncryption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, never>) => withStepUp(() => api<HostTask>('/server/storage/encrypted/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
