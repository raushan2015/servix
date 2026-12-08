'use client';

import type { StorageOverview } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Look for newly attached drives. */
export function useRescanDrives() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<StorageOverview>('/server/storage/rescan', { method: 'POST' }),
    onSuccess: () => invalidateStorage(qc),
  });
}
