// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeWorkloadView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useCancelComputeWorkload() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (id: string) =>
      sApi<ComputeWorkloadView>(`/compute/workloads/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
