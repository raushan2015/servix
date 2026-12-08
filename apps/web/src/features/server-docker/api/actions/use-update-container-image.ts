'use client';

import type { HostTask } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Update a container to the newest image of its tag. Returns the task that pulls, makes it again and deletes the old image. */
export function useUpdateContainerImage() {
  return useMutation({
    mutationFn: (c: { id: string; name: string }) => withStepUp(() => api<HostTask>('/server/docker/containers/update-image', { method: 'POST', body: JSON.stringify({ id: c.id, label: c.name }) })),
  });
}
