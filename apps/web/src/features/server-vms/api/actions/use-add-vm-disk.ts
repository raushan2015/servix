'use client';

import type { addVmDiskSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Create an empty disk and attach it to the VM. */
export function useAddVmDisk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof addVmDiskSchema>) =>
      api<{ target: string; live: boolean }>('/server/vms/disks', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateVms(qc),
  });
}
