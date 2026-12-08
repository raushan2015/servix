'use client';

import type { unmountPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Unmount a filesystem. */
export function useUnmountPartition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof unmountPartitionSchema>) => api<{ ok: true }>('/server/storage/unmount', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
