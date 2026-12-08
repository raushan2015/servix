'use client';

import type { BootOrder } from '@servix/types';
import type { bootEntryActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Enable, disable or boot-once a UEFI entry. */
export function useBootEntryAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof bootEntryActionSchema>) => withStepUp(() => api<BootOrder>('/server/boot/order/entry', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBoot(qc),
  });
}
