import type { DockerUpdates } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Ask the registries now whether newer images are out for the containers. */
export function useCheckImageUpdates(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      serverApi<DockerUpdates>(serverId, '/server/docker/updates/check', {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: (data) => {
      qc.setQueryData(qk(serverId).docker.updates, data);
      void qc.invalidateQueries({ queryKey: qk(serverId).docker.containers });
    },
  });
}
