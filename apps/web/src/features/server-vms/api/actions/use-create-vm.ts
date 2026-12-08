'use client';

import type { VmTask } from '@servix/types';
import type { z } from 'zod';
import type { createVmSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Create a VM; returns the background task. */
export function useCreateVm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof createVmSchema>) =>
      withStepUp(() => api<VmTask>('/server/vms', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateVms(qc),
  });
}
