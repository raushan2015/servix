'use client';

import type { vmBootSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Set what a VM starts from, in order. */
export function useSetVmBoot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof vmBootSchema>) =>
      api<{ ok: true }>('/server/vms/boot', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateVms(qc),
  });
}
