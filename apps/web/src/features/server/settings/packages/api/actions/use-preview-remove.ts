'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** What removing these packages would take with them — nothing is changed. */
export function usePreviewRemove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { names: string[]; purge?: boolean }) => withStepUp(() => api<{ removes: string[]; text: string }>('/server/packages/remove/preview', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
