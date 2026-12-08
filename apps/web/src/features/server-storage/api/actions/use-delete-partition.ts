'use client';

import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Delete an unmounted partition. */
export function useDeletePartition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof storageDeviceSchema>) => withStepUp(() => api<{ ok: true }>('/server/storage/partitions/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
