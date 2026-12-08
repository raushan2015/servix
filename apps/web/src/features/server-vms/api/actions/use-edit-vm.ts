'use client';

import type { z } from 'zod';
import type { editVmSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Edit VM: write the VM's definition anew from the whole form (live = false: it waits for the next full shutdown and start). */
export function useEditVm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof editVmSchema>) =>
      withStepUp(() =>
        api<{ ok: true; live: boolean }>('/server/vms/edit', { method: 'POST', body: JSON.stringify(input) }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
