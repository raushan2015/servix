'use client';

import type { removeVmDiskSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Detach a disk from the VM; optionally delete its file. */
export function useRemoveVmDisk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof removeVmDiskSchema>) =>
      withStepUp(() =>
        api<{ live: boolean; deleted: boolean }>('/server/vms/disks/remove', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
