'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Rebuild the initramfs of every installed kernel. */
export function useRegenerateInitramfs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<{ output: string }>('/server/boot/initramfs', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateBoot(qc),
  });
}
