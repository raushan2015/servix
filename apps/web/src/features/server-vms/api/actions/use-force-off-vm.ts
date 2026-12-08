'use client';

import type { z } from 'zod';
import type { vmNameSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Pull the virtual power cord (asks for your password once per 3 hours). */
export function useForceOffVm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof vmNameSchema>) =>
      withStepUp(() =>
        api<{ ok: true }>('/server/vms/force-off', { method: 'POST', body: JSON.stringify(input) }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
