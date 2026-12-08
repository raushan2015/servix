'use client';

import type { resizeVmDiskSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Make a disk of the VM larger. */
export function useResizeVmDisk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof resizeVmDiskSchema>) =>
      api<{ ok: true }>('/server/vms/disks/resize', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateVms(qc),
  });
}
