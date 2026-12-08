'use client';

import type { z } from 'zod';
import type { removeContainerSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Remove a container (asks for your password once per 3 hours). */
export function useRemoveContainer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof removeContainerSchema>) => withStepUp(() => api<{ ok: true }>('/server/docker/containers/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
