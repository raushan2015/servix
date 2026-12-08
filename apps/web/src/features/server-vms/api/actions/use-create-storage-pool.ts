'use client';

import type { z } from 'zod';
import type { storagePoolSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Add a folder-backed storage pool. */
export function useCreateStoragePool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof storagePoolSchema>) =>
      withStepUp(() =>
        api<{ ok: true }>('/server/vms/pools', { method: 'POST', body: JSON.stringify(input) }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
