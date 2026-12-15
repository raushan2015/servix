// Author: RAUSHAN KUMAR CHAUDHARY
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useTriggerComputeRebalance() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: () =>
      sApi<{ dispatchedLocal: number; dispatchedRemote: number; deferred: number }>('/compute/scheduler/rebalance', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
