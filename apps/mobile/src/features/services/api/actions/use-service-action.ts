import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { invalidateHostServices } from '../invalidate';

export interface ServiceActionInput {
  name: string;
  action: 'start' | 'stop' | 'restart' | 'reload';
}

export function useServiceAction(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ServiceActionInput) =>
      serverApi<{ ok: true }>(serverId, '/server/services/action', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateHostServices(qc, serverId),
  });
}
