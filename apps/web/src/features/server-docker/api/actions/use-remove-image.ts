'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Remove an image. */
export function useRemoveImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; force?: boolean }) => withStepUp(() => api<{ ok: true }>('/server/docker/images/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
