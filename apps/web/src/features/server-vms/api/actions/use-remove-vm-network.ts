'use client';

import type { z } from 'zod';
import type { vmNameSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Stop and remove a network. */
export function useRemoveVmNetwork() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof vmNameSchema>) =>
      withStepUp(() =>
        api<{ ok: true }>('/server/vms/networks/remove', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
