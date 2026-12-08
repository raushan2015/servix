'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBoot } from '../invalidate';

/** Regenerate the boot menu (update-grub). */
export function useUpdateBootloader() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<{ output: string }>('/server/boot/bootloader/update', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateBoot(qc),
  });
}
