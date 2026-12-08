'use client';

import type { z } from 'zod';
import type { snapshotSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Snapshot a VM. */
export function useCreateSnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof snapshotSchema>) =>
      api<{ ok: true }>('/server/vms/snapshots', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateVms(qc),
  });
}
