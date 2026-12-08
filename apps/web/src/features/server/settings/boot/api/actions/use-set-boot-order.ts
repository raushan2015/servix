'use client';

import type { BootOrder } from '@servix/types';
import type { bootOrderSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** UEFI boot order. */
export function useSetBootOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof bootOrderSchema>) => withStepUp(() => api<BootOrder>('/server/boot/order', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: (order) => {
      qc.setQueryData(qk.boot.order, order);
      return invalidateBoot(qc);
    },
  });
}
