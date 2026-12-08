'use client';

import type { z } from 'zod';
import type { undefineVmSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Delete a stopped VM, optionally with its disks. */
export function useDeleteVm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof undefineVmSchema>) =>
      withStepUp(() =>
        api<{ ok: true }>('/server/vms/delete', { method: 'POST', body: JSON.stringify(input) }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
