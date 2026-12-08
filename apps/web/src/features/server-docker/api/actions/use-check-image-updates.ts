'use client';

import type { DockerUpdates } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Ask the registries now whether newer images are out for the containers. */
export function useCheckImageUpdates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<DockerUpdates>('/server/docker/updates/check', { method: 'POST', body: '{}' }),
    onSuccess: (d) => {
      qc.setQueryData(qk.docker.updates, d);
      void qc.invalidateQueries({ queryKey: qk.docker.containers });
    },
  });
}
