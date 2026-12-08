import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Update a container to the newest image of its tag (step-up required). */
export function useUpdateContainerImage(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (container: { id: string; name: string }) =>
      withStepUp(serverId, () =>
        serverApi<HostTask>(serverId, '/server/docker/containers/update-image', {
          method: 'POST',
          body: JSON.stringify({ id: container.id, label: container.name }),
        }),
      ),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}
