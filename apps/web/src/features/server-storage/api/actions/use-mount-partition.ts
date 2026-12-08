'use client';

import type { mountPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Mount a filesystem under /mnt, /media or /srv. */
export function useMountPartition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof mountPartitionSchema>) => api<{ mountPoint: string }>('/server/storage/mount', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
