import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { invalidateHostServices } from '../invalidate';

export interface ServiceStartupInput {
  name: string;
  action: 'enable' | 'disable' | 'mask' | 'unmask';
}

export function useSetServiceStartup(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ServiceStartupInput) =>
      serverApi<{ ok: true }>(serverId, '/server/services/startup', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateHostServices(qc, serverId),
  });
}
