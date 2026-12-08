import type { containerActionSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { serverApi } from '@/lib/api';
import { invalidateDocker } from '../invalidate';

/** Start, stop, restart, pause, unpause or kill a container. */
export function useContainerAction(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.infer<typeof containerActionSchema>) =>
      serverApi<{ ok: true }>(serverId, '/server/docker/containers/action', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateDocker(qc, serverId),
  });
}
