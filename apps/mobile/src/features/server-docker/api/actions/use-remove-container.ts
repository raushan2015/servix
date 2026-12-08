import type { removeContainerSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { serverApi } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Remove a container (asks for your password once per 3 hours via step-up). */
export function useRemoveContainer(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof removeContainerSchema>) =>
      withStepUp(serverId, () =>
        serverApi<{ ok: true }>(serverId, '/server/docker/containers/remove', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}
