'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateDocker } from '../invalidate';

/** Pull an image (waits until done). */
export function usePullImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (image: string) => api<{ ok: true }>('/server/docker/images/pull', { method: 'POST', body: JSON.stringify({ image }) }),
    onSuccess: () => invalidateDocker(qc),
  });
}
