'use client';

import type { z } from 'zod';
import type { poolActionSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Start / stop / refresh a storage pool. */
export function useStoragePoolAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof poolActionSchema>) =>
      api<{ ok: true }>('/server/vms/pools/action', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateVms(qc),
  });
}
