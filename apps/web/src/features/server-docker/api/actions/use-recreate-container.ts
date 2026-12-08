'use client';

import type { RecreateContainerInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Make a container again with a changed image, ports, volumes, devices…; answers the new container's id. */
export function useRecreateContainer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RecreateContainerInput) => withStepUp(() => api<{ id: string }>('/server/docker/containers/recreate', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
