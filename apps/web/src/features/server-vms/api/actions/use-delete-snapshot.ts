'use client';

import type { z } from 'zod';
import type { snapshotSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Delete a snapshot. */
export function useDeleteSnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof snapshotSchema>) =>
      withStepUp(() =>
        api<{ ok: true }>('/server/vms/snapshots/delete', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
