'use client';

import type { VmTask } from '@servix/types';
import type { cloneVmSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Copy a shut-down VM in the background (progress shows in the tasks toast). */
export function useCloneVm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof cloneVmSchema>) =>
      api<VmTask>('/server/vms/clone', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateVms(qc),
  });
}
