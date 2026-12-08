'use client';

import type { partitionLabelSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Rename a filesystem label. */
export function useSetPartitionLabel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof partitionLabelSchema>) => api<{ ok: true }>('/server/storage/label', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
