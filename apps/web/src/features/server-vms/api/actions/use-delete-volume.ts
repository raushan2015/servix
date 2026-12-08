'use client';

import type { z } from 'zod';
import type { deleteVolumeSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Delete an ISO or disk volume. */
export function useDeleteVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof deleteVolumeSchema>) =>
      withStepUp(() =>
        api<{ ok: true }>('/server/vms/volumes/delete', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
