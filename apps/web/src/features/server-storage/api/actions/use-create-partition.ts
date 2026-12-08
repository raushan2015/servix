'use client';

import type { StoragePartition } from '@servix/types';
import type { createPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** New partition in the largest free gap (optionally formatted). */
export function useCreatePartition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof createPartitionSchema>) => withStepUp(() => api<StoragePartition>('/server/storage/partitions', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
